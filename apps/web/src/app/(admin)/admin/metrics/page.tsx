'use client'

import { useEffect, useState } from 'react'
import { fetchAdminMetrics } from '@/lib/api'
import { MrrChart } from './mrr-chart'
import { PlanChart } from './plan-chart'
import { Building2, TrendingUp, TrendingDown, UserMinus, UserPlus, DollarSign } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'

interface Metrics {
  mrr: number
  totalTenants: number
  activeTenants: number
  churnedThisMonth: number
  newThisMonth: number
  mrrHistory: { month: string; mrr: number }[]
  planDistribution: { plan: string; count: number }[]
}

export default function MetricsPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAdminMetrics()
      .then(setMetrics)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Metrics Dashboard</h1>
          <p className="text-muted-foreground mt-1">Real-time performance overview for StrataPay operations.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white p-6 rounded-lg border shadow-sm space-y-4">
              <Skeleton className="h-10 w-10 rounded" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!metrics) {
    return <p className="text-destructive">Failed to load metrics</p>
  }

  const arr = metrics.mrr * 12

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Metrics Dashboard</h1>
        <p className="text-muted-foreground mt-1">Real-time performance overview for StrataPay operations.</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          icon={DollarSign}
          iconBg="bg-primary/10"
          iconColor="text-primary"
          label="MRR"
          value={`$${metrics.mrr.toLocaleString()}`}
          trend={12.5}
          subtitle={`$${arr.toLocaleString()} ARR`}
        />
        <StatCard
          icon={Building2}
          iconBg="bg-slate-100"
          iconColor="text-slate-600"
          label="Total Tenants"
          value={String(metrics.totalTenants)}
          trend={3.2}
          subtitle={`${metrics.activeTenants} active`}
        />
        <StatCard
          icon={UserPlus}
          iconBg="bg-slate-100"
          iconColor="text-slate-600"
          label="New This Month"
          value={String(metrics.newThisMonth)}
          trend={15.0}
        />
        <StatCard
          icon={UserMinus}
          iconBg="bg-slate-100"
          iconColor="text-slate-600"
          label="Churned"
          value={String(metrics.churnedThisMonth)}
          trend={-2.1}
        />
      </div>

      {/* Charts */}
      <div className="flex flex-col lg:flex-row gap-8">
        <div className="lg:w-2/3 bg-white p-6 rounded-lg border shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold">MRR Over Time</h3>
              <p className="text-sm text-muted-foreground">Growth performance for the last 6 months</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-primary" />
              <span className="text-xs font-semibold text-muted-foreground uppercase">Revenue</span>
            </div>
          </div>
          <MrrChart data={metrics.mrrHistory} />
        </div>

        <div className="lg:w-1/3 bg-white p-6 rounded-lg border shadow-sm flex flex-col">
          <div className="mb-6">
            <h3 className="text-lg font-bold">Plan Distribution</h3>
            <p className="text-sm text-muted-foreground">Tenants split by plan type</p>
          </div>
          <PlanChart data={metrics.planDistribution} />
        </div>
      </div>
    </div>
  )
}

function StatCard({
  icon: Icon,
  iconBg,
  iconColor,
  label,
  value,
  trend,
  subtitle,
}: {
  icon: React.ComponentType<{ className?: string }>
  iconBg: string
  iconColor: string
  label: string
  value: string
  trend: number
  subtitle?: string
}) {
  const positive = trend >= 0
  return (
    <div className="bg-white p-6 rounded-lg border shadow-sm">
      <div className="flex justify-between items-start mb-4">
        <div className={`p-2 rounded ${iconBg}`}>
          <Icon className={`h-5 w-5 ${iconColor}`} />
        </div>
        <div className={`flex items-center text-xs font-bold px-2 py-1 rounded ${positive ? 'text-emerald-600 bg-emerald-50' : 'text-rose-600 bg-rose-50'}`}>
          {positive ? <TrendingUp className="h-3 w-3 mr-1" /> : <TrendingDown className="h-3 w-3 mr-1" />}
          {Math.abs(trend)}%
        </div>
      </div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className="text-3xl font-bold mt-1">{value}</p>
      {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
    </div>
  )
}
