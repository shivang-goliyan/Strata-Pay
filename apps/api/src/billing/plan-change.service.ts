import { Injectable, HttpStatus, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Decimal from 'decimal.js';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';
import { calculateProration, ProrationResult, ProrationError, PlanTier } from './proration';
import { AppException } from '../common/exceptions/app.exception';

@Injectable()
export class PlanChangeService {
  private logger = new Logger(PlanChangeService.name);

  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
    private events: EventEmitter2,
  ) {}

  async preview(tenantId: string, targetPlanId: string) {
    const sub = await this.getActiveSubscription(tenantId);
    const targetPlan = await this.getPlan(targetPlanId);

    try {
      const result = calculateProration({
        currentPlan: {
          priceMonthly: new Decimal(sub.plan.priceMonthly.toString()),
          tier: sub.plan.tier as PlanTier,
        },
        targetPlan: {
          priceMonthly: new Decimal(targetPlan.priceMonthly.toString()),
          tier: targetPlan.tier as PlanTier,
        },
        periodStart: sub.currentPeriodStart,
        periodEnd: sub.currentPeriodEnd,
        switchTimestamp: new Date(),
      });

      return {
        ...serializeProration(result),
        fromPlan: sub.plan,
        toPlan: targetPlan,
        currentPeriodEnd: sub.currentPeriodEnd,
      };
    } catch (err) {
      if (err instanceof ProrationError) {
        throw new AppException(err.message, 'PRORATION_ERROR', HttpStatus.BAD_REQUEST);
      }
      throw err;
    }
  }

  async execute(tenantId: string, targetPlanId: string, userId: string) {
    const sub = await this.getActiveSubscription(tenantId);
    const targetPlan = await this.getPlan(targetPlanId);
    const currentPlan = sub.plan;

    await this.assertNoPendingTransition(sub.id);

    const now = new Date();
    let proration: ProrationResult;
    try {
      proration = calculateProration({
        currentPlan: {
          priceMonthly: new Decimal(currentPlan.priceMonthly.toString()),
          tier: currentPlan.tier as PlanTier,
        },
        targetPlan: {
          priceMonthly: new Decimal(targetPlan.priceMonthly.toString()),
          tier: targetPlan.tier as PlanTier,
        },
        periodStart: sub.currentPeriodStart,
        periodEnd: sub.currentPeriodEnd,
        switchTimestamp: now,
      });
    } catch (err) {
      if (err instanceof ProrationError) {
        throw new AppException(err.message, 'PRORATION_ERROR', HttpStatus.BAD_REQUEST);
      }
      throw err;
    }

    // Downgrade to free: schedule for end of period
    if (targetPlan.tier === 'FREE') {
      return this.scheduleFreeDowngrade(sub, targetPlan, proration, now, userId);
    }

    // Create transition record
    const transition = await this.prisma.$tenant.planTransition.create({
      data: {
        subscriptionId: sub.id,
        fromPlanId: currentPlan.id,
        toPlanId: targetPlan.id,
        state: 'PENDING',
        creditAmount: proration.creditAmount,
        chargeAmount: proration.chargeAmount,
        netAmount: proration.netAmount,
        prorationTimestamp: now,
        initiatedBy: userId,
      },
    });

    await this.prisma.$tenant.planTransition.update({
      where: { id: transition.id },
      data: { state: 'MIGRATING' },
    });

    // Stripe update
    try {
      if (!sub.stripeSubscriptionId || !targetPlan.stripePriceId) {
        throw new Error('Missing Stripe configuration for this subscription or plan');
      }
      await this.stripe.updateSubscriptionPrice(
        sub.stripeSubscriptionId,
        targetPlan.stripePriceId,
      );
    } catch (err) {
      await this.prisma.$tenant.planTransition.update({
        where: { id: transition.id },
        data: { state: 'FAILED', error: (err as Error).message },
      });
      throw new AppException(
        'Payment provider update failed',
        'STRIPE_UPDATE_FAILED',
        HttpStatus.BAD_GATEWAY,
      );
    }

    // DB update
    try {
      await this.prisma.$tenant.subscription.update({
        where: { id: sub.id },
        data: { planId: targetPlan.id },
      });
    } catch (err) {
      this.logger.error(`DB update failed after Stripe success, rolling back: ${(err as Error).message}`);
      try {
        await this.stripe.updateSubscriptionPrice(
          sub.stripeSubscriptionId!,
          currentPlan.stripePriceId!,
        );
      } catch (rollbackErr) {
        this.logger.error(`Stripe rollback also failed: ${(rollbackErr as Error).message}`);
      }
      await this.prisma.$tenant.planTransition.update({
        where: { id: transition.id },
        data: { state: 'ROLLED_BACK', error: (err as Error).message },
      });
      throw new AppException(
        'Plan change rolled back',
        'DB_UPDATE_FAILED',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    await this.prisma.$tenant.planTransition.update({
      where: { id: transition.id },
      data: { state: 'COMPLETED', completedAt: new Date() },
    });

    this.events.emit('plan.changed', {
      tenantId,
      data: {
        subscriptionId: sub.id,
        fromPlan: { id: currentPlan.id, tier: currentPlan.tier },
        toPlan: { id: targetPlan.id, tier: targetPlan.tier },
        proration: serializeProration(proration),
      },
    });

    return {
      transition: { id: transition.id, state: 'COMPLETED' as const },
      proration: serializeProration(proration),
    };
  }

  private async scheduleFreeDowngrade(
    sub: any,
    targetPlan: any,
    proration: ProrationResult,
    now: Date,
    userId: string,
  ) {
    const transition = await this.prisma.$tenant.planTransition.create({
      data: {
        subscriptionId: sub.id,
        fromPlanId: sub.plan.id,
        toPlanId: targetPlan.id,
        state: 'PENDING',
        creditAmount: proration.creditAmount,
        chargeAmount: proration.chargeAmount,
        netAmount: proration.netAmount,
        prorationTimestamp: now,
        initiatedBy: userId,
      },
    });

    await this.prisma.$tenant.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: true },
    });

    if (sub.stripeSubscriptionId) {
      await this.stripe.cancelSubscription(sub.stripeSubscriptionId, true);
    }

    return {
      transition: { id: transition.id, state: 'PENDING' as const },
      proration: serializeProration(proration),
      scheduledFor: sub.currentPeriodEnd,
    };
  }

  private async getActiveSubscription(tenantId: string) {
    const sub = await this.prisma.$tenant.subscription.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      include: { plan: true },
    });
    if (!sub) {
      throw new AppException(
        'No active subscription',
        'NO_ACTIVE_SUB',
        HttpStatus.NOT_FOUND,
      );
    }
    return sub;
  }

  private async getPlan(planId: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan || !plan.isActive) {
      throw new AppException('Plan not found', 'PLAN_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return plan;
  }

  private async assertNoPendingTransition(subscriptionId: string) {
    const pending = await this.prisma.$tenant.planTransition.findFirst({
      where: {
        subscriptionId,
        state: { in: ['PENDING', 'MIGRATING'] },
      },
    });
    if (pending) {
      throw new AppException(
        'A plan change is already in progress',
        'TRANSITION_IN_PROGRESS',
        HttpStatus.CONFLICT,
      );
    }
  }
}

function serializeProration(p: ProrationResult) {
  return {
    creditAmount: p.creditAmount.toFixed(2),
    chargeAmount: p.chargeAmount.toFixed(2),
    netAmount: p.netAmount.toFixed(2),
    explanation: p.explanation,
  };
}
