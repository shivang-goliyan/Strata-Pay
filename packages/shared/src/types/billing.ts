export type PlanTier = 'FREE' | 'STARTER' | 'PRO' | 'ENTERPRISE';
export type PlanInterval = 'MONTHLY' | 'ANNUAL';
export type SubscriptionStatus = 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'TRIALING';
export type TransitionState = 'PENDING' | 'MIGRATING' | 'COMPLETED' | 'FAILED' | 'ROLLED_BACK';
export type InvoiceStatus = 'DRAFT' | 'OPEN' | 'PAID' | 'VOID' | 'UNCOLLECTIBLE';

export interface Plan {
  id: string;
  name: string;
  tier: PlanTier;
  stripePriceId: string | null;
  priceMonthly: number;
  interval: PlanInterval;
  features: Record<string, unknown>;
  maxUsers: number;
  maxApiKeys: number;
  isActive: boolean;
}

export interface Subscription {
  id: string;
  tenantId: string;
  planId: string;
  stripeSubscriptionId: string | null;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
}

export interface ProrationPreview {
  creditAmount: number;
  chargeAmount: number;
  netAmount: number;
  fromPlan: Plan;
  toPlan: Plan;
  prorationTimestamp: string;
}

export interface Invoice {
  id: string;
  tenantId: string;
  stripeInvoiceId: string;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  invoiceUrl: string | null;
  paidAt: string | null;
  createdAt: string;
}
