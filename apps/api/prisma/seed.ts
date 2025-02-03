import {
  PrismaClient, IsolationMode, PlanTier, PlanInterval, UserRole,
  SubscriptionStatus, InvoiceStatus, DeliveryStatus, AuditAction, ActorType,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // ── Plans ──
  const freePlan = await prisma.plan.create({
    data: {
      name: 'Free', tier: PlanTier.FREE, priceMonthly: 0,
      interval: PlanInterval.MONTHLY, features: { apiCalls: 1000, storage: '100MB' },
      maxUsers: 2, maxApiKeys: 1,
    },
  });

  const starterPlan = await prisma.plan.create({
    data: {
      name: 'Starter', tier: PlanTier.STARTER, priceMonthly: 2900,
      stripePriceId: 'price_starter_monthly',
      interval: PlanInterval.MONTHLY, features: { apiCalls: 10000, storage: '1GB' },
      maxUsers: 5, maxApiKeys: 3,
    },
  });

  const proPlan = await prisma.plan.create({
    data: {
      name: 'Pro', tier: PlanTier.PRO, priceMonthly: 9900,
      stripePriceId: 'price_pro_monthly',
      interval: PlanInterval.MONTHLY, features: { apiCalls: 100000, storage: '10GB' },
      maxUsers: 20, maxApiKeys: 10,
    },
  });

  const enterprisePlan = await prisma.plan.create({
    data: {
      name: 'Enterprise', tier: PlanTier.ENTERPRISE, priceMonthly: 29900,
      stripePriceId: 'price_enterprise_monthly',
      interval: PlanInterval.MONTHLY, features: { apiCalls: -1, storage: '100GB' },
      maxUsers: 100, maxApiKeys: 50,
    },
  });

  const passwordHash = await bcrypt.hash('password123', 10);

  // ── Platform tenant (super admin) ──
  const platformTenant = await prisma.tenant.create({
    data: {
      name: 'StrataPay Platform', slug: 'platform',
      isolationMode: IsolationMode.SHARED, status: 'ACTIVE',
    },
  });

  await prisma.user.create({
    data: {
      email: 'admin@stratapay.dev', passwordHash, tenantId: platformTenant.id,
      role: UserRole.SUPER_ADMIN,
    },
  });

  // ── Acme Corp (Starter plan, shared schema) ──
  const acmeTenant = await prisma.tenant.create({
    data: {
      name: 'Acme Corp', slug: 'acme',
      isolationMode: IsolationMode.SHARED, stripeCustomerId: 'cus_acme_test',
    },
  });

  const acmeAdmin = await prisma.user.create({
    data: { email: 'admin@acme.com', passwordHash, tenantId: acmeTenant.id, role: UserRole.TENANT_ADMIN },
  });
  const acmeDev = await prisma.user.create({
    data: { email: 'dev@acme.com', passwordHash, tenantId: acmeTenant.id, role: UserRole.MEMBER },
  });

  const acmeSub = await prisma.subscription.create({
    data: {
      tenantId: acmeTenant.id, planId: starterPlan.id,
      stripeSubscriptionId: 'sub_acme_test', status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: new Date('2026-03-01'), currentPeriodEnd: new Date('2026-04-01'),
    },
  });

  // historical invoices for Acme
  await prisma.invoice.createMany({
    data: [
      {
        tenantId: acmeTenant.id, subscriptionId: acmeSub.id,
        stripeInvoiceId: 'in_acme_jan', amount: 2900, currency: 'usd',
        status: InvoiceStatus.PAID, paidAt: new Date('2026-01-03'),
        invoiceUrl: 'https://invoice.stripe.com/i/acme-jan', createdAt: new Date('2026-01-01'),
      },
      {
        tenantId: acmeTenant.id, subscriptionId: acmeSub.id,
        stripeInvoiceId: 'in_acme_feb', amount: 2900, currency: 'usd',
        status: InvoiceStatus.PAID, paidAt: new Date('2026-02-02'),
        invoiceUrl: 'https://invoice.stripe.com/i/acme-feb', createdAt: new Date('2026-02-01'),
      },
      {
        tenantId: acmeTenant.id, subscriptionId: acmeSub.id,
        stripeInvoiceId: 'in_acme_mar', amount: 2900, currency: 'usd',
        status: InvoiceStatus.OPEN, createdAt: new Date('2026-03-01'),
      },
    ],
  });

  // webhook endpoint with mixed deliveries
  const acmeWebhook = await prisma.webhookEndpoint.create({
    data: {
      tenantId: acmeTenant.id,
      url: 'https://acme.com/webhooks/stratapay',
      events: JSON.stringify(['invoice.paid', 'subscription.updated', 'plan.changed']),
      secret: 'whsec_acme_demo_secret_do_not_use',
      isActive: true,
    },
  });

  await prisma.webhookDelivery.createMany({
    data: [
      {
        endpointId: acmeWebhook.id, event: 'invoice.paid',
        payload: { invoiceId: 'in_acme_jan', amount: 2900 },
        status: DeliveryStatus.DELIVERED, httpStatus: 200, attempts: 1,
        lastAttemptAt: new Date('2026-01-03T10:01:00Z'), createdAt: new Date('2026-01-03T10:00:00Z'),
      },
      {
        endpointId: acmeWebhook.id, event: 'invoice.paid',
        payload: { invoiceId: 'in_acme_feb', amount: 2900 },
        status: DeliveryStatus.DELIVERED, httpStatus: 200, attempts: 1,
        lastAttemptAt: new Date('2026-02-02T09:31:00Z'), createdAt: new Date('2026-02-02T09:30:00Z'),
      },
      {
        endpointId: acmeWebhook.id, event: 'subscription.updated',
        payload: { subscriptionId: 'sub_acme_test', status: 'active' },
        status: DeliveryStatus.FAILED, httpStatus: 502, attempts: 3,
        lastAttemptAt: new Date('2026-02-15T14:45:00Z'), createdAt: new Date('2026-02-15T14:30:00Z'),
      },
    ],
  });

  // audit log entries
  await prisma.auditLog.createMany({
    data: [
      {
        tenantId: acmeTenant.id, actorId: acmeAdmin.id, actorType: ActorType.USER,
        action: AuditAction.CREATE, entityType: 'Subscription', entityId: acmeSub.id,
        newValues: { planId: starterPlan.id, status: 'ACTIVE' },
        metadata: {}, timestamp: new Date('2026-01-01T08:00:00Z'),
      },
      {
        tenantId: acmeTenant.id, actorId: acmeAdmin.id, actorType: ActorType.USER,
        action: AuditAction.CREATE, entityType: 'User', entityId: acmeDev.id,
        newValues: { email: 'dev@acme.com', role: 'MEMBER' },
        metadata: { invitedBy: acmeAdmin.id }, timestamp: new Date('2026-01-05T11:22:00Z'),
      },
      {
        tenantId: acmeTenant.id, actorId: acmeAdmin.id, actorType: ActorType.USER,
        action: AuditAction.CREATE, entityType: 'WebhookEndpoint', entityId: acmeWebhook.id,
        newValues: { url: 'https://acme.com/webhooks/stratapay' },
        metadata: {}, timestamp: new Date('2026-01-10T16:05:00Z'),
      },
      {
        tenantId: acmeTenant.id, actorId: null, actorType: ActorType.STRIPE_WEBHOOK,
        action: AuditAction.UPDATE, entityType: 'Invoice', entityId: 'in_acme_jan',
        oldValues: { status: 'OPEN' }, newValues: { status: 'PAID' },
        metadata: { stripeEvent: 'evt_jan_paid' }, timestamp: new Date('2026-01-03T10:00:00Z'),
      },
      {
        tenantId: acmeTenant.id, actorId: null, actorType: ActorType.STRIPE_WEBHOOK,
        action: AuditAction.UPDATE, entityType: 'Invoice', entityId: 'in_acme_feb',
        oldValues: { status: 'OPEN' }, newValues: { status: 'PAID' },
        metadata: { stripeEvent: 'evt_feb_paid' }, timestamp: new Date('2026-02-02T09:30:00Z'),
      },
    ],
  });

  // ── Globex Corporation (Enterprise, dedicated schema) ──
  const globexTenant = await prisma.tenant.create({
    data: {
      name: 'Globex Corporation', slug: 'globex',
      isolationMode: IsolationMode.DEDICATED, schemaName: 'tenant_globex',
      stripeCustomerId: 'cus_globex_test',
    },
  });

  await prisma.user.create({
    data: { email: 'cto@globex.com', passwordHash, tenantId: globexTenant.id, role: UserRole.TENANT_ADMIN },
  });

  await prisma.subscription.create({
    data: {
      tenantId: globexTenant.id, planId: enterprisePlan.id,
      stripeSubscriptionId: 'sub_globex_test', status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: new Date('2026-03-01'), currentPeriodEnd: new Date('2026-04-01'),
    },
  });

  // ── Cool Startup (Free plan) ──
  const startupTenant = await prisma.tenant.create({
    data: {
      name: 'Cool Startup', slug: 'coolstartup',
      isolationMode: IsolationMode.SHARED,
    },
  });

  await prisma.user.create({
    data: { email: 'founder@coolstartup.io', passwordHash, tenantId: startupTenant.id, role: UserRole.TENANT_ADMIN },
  });

  await prisma.subscription.create({
    data: {
      tenantId: startupTenant.id, planId: freePlan.id,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: new Date('2026-03-01'), currentPeriodEnd: new Date('2026-04-01'),
    },
  });

  console.log('Seed complete: 4 plans, 3 tenants, 5 users, 3 subscriptions, 3 invoices, 5 audit entries, 3 webhook deliveries');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
