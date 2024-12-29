import { Test } from '@nestjs/testing';
import { HttpStatus } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Decimal from 'decimal.js';
import { PlanChangeService } from '../plan-change.service';
import { StripeService } from '../stripe.service';
import { PrismaService } from '../../prisma/prisma.service';

const fakePlanStarter = {
  id: 'plan-starter',
  name: 'Starter',
  tier: 'STARTER',
  stripePriceId: 'price_starter',
  priceMonthly: new Decimal('29'),
  interval: 'MONTHLY',
  features: {},
  maxUsers: 10,
  maxApiKeys: 5,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const fakePlanPro = {
  id: 'plan-pro',
  name: 'Pro',
  tier: 'PRO',
  stripePriceId: 'price_pro',
  priceMonthly: new Decimal('99'),
  interval: 'MONTHLY',
  features: {},
  maxUsers: 50,
  maxApiKeys: 20,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const now = new Date(2026, 2, 16);
const fakeSub = {
  id: 'sub-1',
  tenantId: 'tenant-1',
  planId: 'plan-starter',
  stripeSubscriptionId: 'sub_stripe_1',
  status: 'ACTIVE',
  currentPeriodStart: new Date(2026, 2, 1),
  currentPeriodEnd: new Date(2026, 2, 31),
  cancelAtPeriodEnd: false,
  plan: fakePlanStarter,
};

function mockPrisma() {
  const tenantProxy = {
    subscription: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    planTransition: {
      findFirst: jest.fn(),
      create: jest.fn().mockImplementation((args: any) => ({
        id: 'transition-1',
        ...args.data,
      })),
      update: jest.fn(),
    },
  };
  return {
    plan: {
      findUnique: jest.fn(),
    },
    $tenant: tenantProxy,
  };
}

function mockStripe() {
  return {
    updateSubscriptionPrice: jest.fn().mockResolvedValue({}),
    cancelSubscription: jest.fn().mockResolvedValue({}),
  };
}

describe('PlanChangeService', () => {
  let service: PlanChangeService;
  let prisma: ReturnType<typeof mockPrisma>;
  let stripe: ReturnType<typeof mockStripe>;

  beforeEach(async () => {
    prisma = mockPrisma();
    stripe = mockStripe();

    jest.useFakeTimers({ now });

    const mod = await Test.createTestingModule({
      providers: [
        PlanChangeService,
        { provide: PrismaService, useValue: prisma },
        { provide: StripeService, useValue: stripe },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();
    service = mod.get(PlanChangeService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function setupHappyPath() {
    prisma.$tenant.subscription.findFirst.mockResolvedValue(fakeSub);
    prisma.plan.findUnique.mockResolvedValue(fakePlanPro);
    prisma.$tenant.planTransition.findFirst.mockResolvedValue(null);
    prisma.$tenant.subscription.update.mockResolvedValue({});
    prisma.$tenant.planTransition.update.mockResolvedValue({});
  }

  it('blocks concurrent transitions', async () => {
    prisma.$tenant.subscription.findFirst.mockResolvedValue(fakeSub);
    prisma.plan.findUnique.mockResolvedValue(fakePlanPro);
    prisma.$tenant.planTransition.findFirst.mockResolvedValue({
      id: 'existing-transition',
      state: 'MIGRATING',
    });

    await expect(
      service.execute('tenant-1', 'plan-pro', 'user-1'),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('marks failed on Stripe error', async () => {
    prisma.$tenant.subscription.findFirst.mockResolvedValue(fakeSub);
    prisma.plan.findUnique.mockResolvedValue(fakePlanPro);
    prisma.$tenant.planTransition.findFirst.mockResolvedValue(null);
    stripe.updateSubscriptionPrice.mockRejectedValue(new Error('card_declined'));

    await expect(
      service.execute('tenant-1', 'plan-pro', 'user-1'),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_GATEWAY });

    expect(prisma.$tenant.planTransition.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: 'FAILED' }),
      }),
    );
  });

  it('rolls back on DB failure', async () => {
    prisma.$tenant.subscription.findFirst.mockResolvedValue(fakeSub);
    prisma.plan.findUnique.mockResolvedValue(fakePlanPro);
    prisma.$tenant.planTransition.findFirst.mockResolvedValue(null);
    prisma.$tenant.subscription.update.mockRejectedValue(new Error('constraint violation'));

    await expect(
      service.execute('tenant-1', 'plan-pro', 'user-1'),
    ).rejects.toMatchObject({ status: HttpStatus.INTERNAL_SERVER_ERROR });

    // Stripe should be reverted
    expect(stripe.updateSubscriptionPrice).toHaveBeenCalledTimes(2);
    expect(stripe.updateSubscriptionPrice).toHaveBeenLastCalledWith(
      'sub_stripe_1',
      'price_starter',
    );

    // Transition marked as rolled back
    expect(prisma.$tenant.planTransition.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: 'ROLLED_BACK' }),
      }),
    );
  });

  it('completes upgrade successfully', async () => {
    setupHappyPath();

    const result = await service.execute('tenant-1', 'plan-pro', 'user-1');

    expect(result.transition.state).toBe('COMPLETED');
    expect(stripe.updateSubscriptionPrice).toHaveBeenCalledWith('sub_stripe_1', 'price_pro');
    expect(prisma.$tenant.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ planId: 'plan-pro' }),
      }),
    );
  });

  it('preview matches execution', async () => {
    setupHappyPath();

    const preview = await service.preview('tenant-1', 'plan-pro');
    const exec = await service.execute('tenant-1', 'plan-pro', 'user-1');

    expect(preview.creditAmount).toBe(exec.proration.creditAmount);
    expect(preview.chargeAmount).toBe(exec.proration.chargeAmount);
    expect(preview.netAmount).toBe(exec.proration.netAmount);
  });

  it('rejects nonexistent plan', async () => {
    prisma.$tenant.subscription.findFirst.mockResolvedValue(fakeSub);
    prisma.plan.findUnique.mockResolvedValue(null);

    await expect(
      service.execute('tenant-1', 'plan-ghost', 'user-1'),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('rejects without active subscription', async () => {
    prisma.$tenant.subscription.findFirst.mockResolvedValue(null);

    await expect(
      service.execute('tenant-1', 'plan-pro', 'user-1'),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('schedules free downgrade', async () => {
    const freePlan = { ...fakePlanStarter, id: 'plan-free', tier: 'FREE', priceMonthly: new Decimal('0') };
    prisma.$tenant.subscription.findFirst.mockResolvedValue(fakeSub);
    prisma.plan.findUnique.mockResolvedValue(freePlan);
    prisma.$tenant.planTransition.findFirst.mockResolvedValue(null);
    prisma.$tenant.subscription.update.mockResolvedValue({});

    const result = await service.execute('tenant-1', 'plan-free', 'user-1');

    expect(result.transition.state).toBe('PENDING');
    expect((result as any).scheduledFor).toEqual(fakeSub.currentPeriodEnd);
    expect(stripe.cancelSubscription).toHaveBeenCalledWith('sub_stripe_1', true);
  });
});
