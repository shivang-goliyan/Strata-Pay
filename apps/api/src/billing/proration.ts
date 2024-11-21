import Decimal from 'decimal.js';

export type PlanTier = 'FREE' | 'STARTER' | 'PRO' | 'ENTERPRISE';

export interface ProrationPlanInput {
  priceMonthly: Decimal;
  tier: PlanTier;
}

export interface ProrationInput {
  currentPlan: ProrationPlanInput;
  targetPlan: ProrationPlanInput;
  periodStart: Date;
  periodEnd: Date;
  switchTimestamp: Date;
}

export interface ProrationResult {
  creditAmount: Decimal;
  chargeAmount: Decimal;
  netAmount: Decimal;
  explanation: string;
}

/**
 * Calendar-day difference between two dates, ignoring time components.
 */
function daysBetween(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

export function calculateProration(input: ProrationInput): ProrationResult {
  const { currentPlan, targetPlan, periodStart, periodEnd, switchTimestamp } = input;

  if (currentPlan.tier === targetPlan.tier) {
    throw new ProrationError('Cannot switch to the same plan');
  }

  const totalDays = daysBetween(periodStart, periodEnd);
  if (totalDays <= 0) {
    throw new ProrationError('Invalid billing period');
  }

  const daysUsed = daysBetween(periodStart, switchTimestamp);
  if (daysUsed < 0 || daysUsed > totalDays) {
    throw new ProrationError('Switch date falls outside the billing period');
  }

  const daysRemaining = totalDays - daysUsed;

  // Free -> Paid: no credit, full charge for new billing cycle
  if (currentPlan.tier === 'FREE') {
    const charge = targetPlan.priceMonthly.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    return {
      creditAmount: new Decimal(0),
      chargeAmount: charge,
      netAmount: charge,
      explanation: `Upgrade from Free to ${targetPlan.tier}. Full charge of $${charge.toFixed(2)} for new billing cycle.`,
    };
  }

  // Paid -> Free: credit remaining days, effective at period end
  if (targetPlan.tier === 'FREE') {
    const dailyRate = currentPlan.priceMonthly.div(totalDays);
    const credit = dailyRate.mul(daysRemaining).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    return {
      creditAmount: credit,
      chargeAmount: new Decimal(0),
      netAmount: credit.neg(),
      explanation: `Downgrade to Free. $${credit.toFixed(2)} credit for ${daysRemaining} unused days. Takes effect at period end.`,
    };
  }

  const dailyRateCurrent = currentPlan.priceMonthly.div(totalDays);
  const dailyRateTarget = targetPlan.priceMonthly.div(totalDays);

  const credit = dailyRateCurrent.mul(daysRemaining).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const charge = dailyRateTarget.mul(daysRemaining).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const net = charge.minus(credit).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const direction = net.gte(0) ? 'Upgrade' : 'Downgrade';

  return {
    creditAmount: credit,
    chargeAmount: charge,
    netAmount: net,
    explanation:
      `${direction} from ${currentPlan.tier} to ${targetPlan.tier}. ` +
      `Credit $${credit.toFixed(2)} (${daysRemaining} days remaining), ` +
      `charge $${charge.toFixed(2)} on new plan. Net: $${net.toFixed(2)}.`,
  };
}

export class ProrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProrationError';
  }
}
