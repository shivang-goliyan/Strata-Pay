import Decimal from 'decimal.js';
import { calculateProration, ProrationError } from '../proration';

const starter = { priceMonthly: new Decimal('29'), tier: 'STARTER' as const };
const pro = { priceMonthly: new Decimal('99'), tier: 'PRO' as const };
const enterprise = { priceMonthly: new Decimal('299'), tier: 'ENTERPRISE' as const };
const free = { priceMonthly: new Decimal('0'), tier: 'FREE' as const };

// 30-day billing period: March 1 - March 31
const periodStart = new Date(2026, 2, 1);
const periodEnd = new Date(2026, 2, 31);

describe('Proration Engine', () => {
  it('prorates mid-month upgrade', () => {
    const result = calculateProration({
      currentPlan: starter,
      targetPlan: pro,
      periodStart,
      periodEnd,
      switchTimestamp: new Date(2026, 2, 16), // day 15, 15 days remaining
    });

    // dailyRateCurrent = 29/30, dailyRateTarget = 99/30
    // credit = (29/30) * 15 = 14.50
    // charge = (99/30) * 15 = 49.50
    // net = 49.50 - 14.50 = 35.00
    expect(result.creditAmount.toFixed(2)).toBe('14.50');
    expect(result.chargeAmount.toFixed(2)).toBe('49.50');
    expect(result.netAmount.toFixed(2)).toBe('35.00');
    expect(result.explanation).toContain('Upgrade');
  });

  it('prorates mid-month downgrade', () => {
    const result = calculateProration({
      currentPlan: pro,
      targetPlan: starter,
      periodStart,
      periodEnd,
      switchTimestamp: new Date(2026, 2, 16),
    });

    expect(result.creditAmount.toFixed(2)).toBe('49.50');
    expect(result.chargeAmount.toFixed(2)).toBe('14.50');
    expect(result.netAmount.toFixed(2)).toBe('-35.00');
    expect(result.explanation).toContain('Downgrade');
  });

  it('prorates day-1 switch', () => {
    const result = calculateProration({
      currentPlan: starter,
      targetPlan: pro,
      periodStart,
      periodEnd,
      switchTimestamp: periodStart, // daysUsed = 0, daysRemaining = 30
    });

    // Full period credit/charge
    expect(result.creditAmount.toFixed(2)).toBe('29.00');
    expect(result.chargeAmount.toFixed(2)).toBe('99.00');
    expect(result.netAmount.toFixed(2)).toBe('70.00');
  });

  it('prorates last-day switch', () => {
    const result = calculateProration({
      currentPlan: starter,
      targetPlan: enterprise,
      periodStart,
      periodEnd,
      switchTimestamp: new Date(2026, 2, 30), // 1 day remaining
    });

    // credit = (29/30) * 1 = 0.97
    // charge = (299/30) * 1 = 9.97
    expect(result.creditAmount.toFixed(2)).toBe('0.97');
    expect(result.chargeAmount.toFixed(2)).toBe('9.97');
    expect(result.netAmount.toFixed(2)).toBe('9.00');
  });

  it('free to paid starts new cycle', () => {
    const result = calculateProration({
      currentPlan: free,
      targetPlan: starter,
      periodStart,
      periodEnd,
      switchTimestamp: new Date(2026, 2, 16),
    });

    expect(result.creditAmount.toFixed(2)).toBe('0.00');
    expect(result.chargeAmount.toFixed(2)).toBe('29.00');
    expect(result.netAmount.toFixed(2)).toBe('29.00');
    expect(result.explanation).toContain('new billing cycle');
  });

  it('paid to free credits remaining', () => {
    const result = calculateProration({
      currentPlan: pro,
      targetPlan: free,
      periodStart,
      periodEnd,
      switchTimestamp: new Date(2026, 2, 11), // 20 days remaining
    });

    // credit = (99/30) * 20 = 66.00
    expect(result.creditAmount.toFixed(2)).toBe('66.00');
    expect(result.chargeAmount.toFixed(2)).toBe('0.00');
    expect(result.netAmount.toFixed(2)).toBe('-66.00');
    expect(result.explanation).toContain('period end');
  });

  it('rejects same plan change', () => {
    expect(() =>
      calculateProration({
        currentPlan: starter,
        targetPlan: { ...starter },
        periodStart,
        periodEnd,
        switchTimestamp: new Date(2026, 2, 16),
      }),
    ).toThrow(ProrationError);
  });

  it('rejects out-of-range switch date', () => {
    expect(() =>
      calculateProration({
        currentPlan: starter,
        targetPlan: pro,
        periodStart,
        periodEnd,
        switchTimestamp: new Date(2026, 3, 5), // after period end
      }),
    ).toThrow('outside the billing period');
  });

  it('handles 28-day February', () => {
    const febStart = new Date(2026, 1, 1);
    const febEnd = new Date(2026, 2, 1); // March 1 = 28 days

    const result = calculateProration({
      currentPlan: starter,
      targetPlan: pro,
      periodStart: febStart,
      periodEnd: febEnd,
      switchTimestamp: new Date(2026, 1, 15), // 14 days remaining
    });

    // credit = (29/28) * 14 = 14.50
    // charge = (99/28) * 14 = 49.50
    expect(result.creditAmount.toFixed(2)).toBe('14.50');
    expect(result.chargeAmount.toFixed(2)).toBe('49.50');
  });

  it('rounds half-cent up', () => {
    // 31-day period, Starter ($29) to Pro ($99), switch on day 10 → 21 remaining
    const janStart = new Date(2026, 0, 1);
    const janEnd = new Date(2026, 1, 1); // 31 days

    const result = calculateProration({
      currentPlan: starter,
      targetPlan: pro,
      periodStart: janStart,
      periodEnd: janEnd,
      switchTimestamp: new Date(2026, 0, 11),
    });

    // credit = (29/31) * 21 = 19.6451... → 19.65
    // charge = (99/31) * 21 = 67.0645... → 67.06
    expect(result.creditAmount.toFixed(2)).toBe('19.65');
    expect(result.chargeAmount.toFixed(2)).toBe('67.06');
    expect(result.netAmount.toFixed(2)).toBe('47.41');
  });

  it('preview matches execution', () => {
    // Exact same inputs should produce exact same numbers
    const input = {
      currentPlan: starter,
      targetPlan: enterprise,
      periodStart,
      periodEnd,
      switchTimestamp: new Date(2026, 2, 20), // 11 days left
    };

    const a = calculateProration(input);
    const b = calculateProration(input);

    expect(a.creditAmount.eq(b.creditAmount)).toBe(true);
    expect(a.chargeAmount.eq(b.chargeAmount)).toBe(true);
    expect(a.netAmount.eq(b.netAmount)).toBe(true);
  });
});
