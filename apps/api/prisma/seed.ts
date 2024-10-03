import { PrismaClient, IsolationMode, PlanTier, PlanInterval, UserRole, SubscriptionStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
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

  const acmeTenant = await prisma.tenant.create({
    data: {
      name: 'Acme Corp', slug: 'acme',
      isolationMode: IsolationMode.SHARED, stripeCustomerId: 'cus_acme_test',
    },
  });

  await prisma.user.create({
    data: { email: 'admin@acme.com', passwordHash, tenantId: acmeTenant.id, role: UserRole.TENANT_ADMIN },
  });
  await prisma.user.create({
    data: { email: 'dev@acme.com', passwordHash, tenantId: acmeTenant.id, role: UserRole.MEMBER },
  });

  await prisma.subscription.create({
    data: {
      tenantId: acmeTenant.id, planId: starterPlan.id,
      stripeSubscriptionId: 'sub_acme_test', status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: new Date('2026-03-01'), currentPeriodEnd: new Date('2026-04-01'),
    },
  });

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

  console.log('Seed complete: 4 plans, 3 tenants, 5 users, 3 subscriptions');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
