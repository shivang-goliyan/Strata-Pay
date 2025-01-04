import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  async getMetrics() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [
      totalTenants,
      activeTenants,
      churnedThisMonth,
      newThisMonth,
      activeSubs,
      planCounts,
      recentInvoices,
    ] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.count({ where: { status: 'ACTIVE' } }),
      this.prisma.tenant.count({
        where: { status: 'CHURNED', updatedAt: { gte: startOfMonth } },
      }),
      this.prisma.tenant.count({
        where: { createdAt: { gte: startOfMonth } },
      }),
      this.prisma.subscription.findMany({
        where: { status: 'ACTIVE' },
        include: { plan: { select: { priceMonthly: true } } },
      }),
      this.prisma.subscription.groupBy({
        by: ['planId'],
        where: { status: 'ACTIVE' },
        _count: true,
      }),
      this.prisma.invoice.findMany({
        where: { status: 'PAID', paidAt: { gte: sixMonthsAgo } },
        select: { amount: true, paidAt: true },
        orderBy: { paidAt: 'asc' },
      }),
    ]);

    let mrr = 0;
    for (const sub of activeSubs) {
      mrr += Number(sub.plan.priceMonthly);
    }

    // aggregate paid invoices by month for MRR history
    const monthlyMap = new Map<string, number>();
    for (const inv of recentInvoices) {
      if (!inv.paidAt) continue;
      const key = `${inv.paidAt.getFullYear()}-${String(inv.paidAt.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap.set(key, (monthlyMap.get(key) || 0) + Number(inv.amount));
    }
    const mrrHistory = Array.from(monthlyMap.entries()).map(([month, total]) => ({
      month,
      mrr: total,
    }));

    // plan distribution with names
    const plans = await this.prisma.plan.findMany({
      where: { id: { in: planCounts.map((p) => p.planId) } },
      select: { id: true, name: true },
    });
    const planMap = new Map(plans.map((p) => [p.id, p.name]));
    const planDistribution = planCounts.map((pc) => ({
      plan: planMap.get(pc.planId) || pc.planId,
      count: pc._count,
    }));

    return {
      mrr,
      totalTenants,
      activeTenants,
      churnedThisMonth,
      newThisMonth,
      mrrHistory,
      planDistribution,
    };
  }
}
