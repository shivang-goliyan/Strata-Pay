'use client'

import { useEffect, useState } from 'react'
import { fetchAdminMetrics } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MrrChart } from './mrr-chart'
import { PlanChart } from './plan-chart'
import { Building2, TrendingUp, UserMinus, UserPlus } from 'lucide-react'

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
    return <p className="text-muted-foreground">Loading metrics...</p>
  }

  if (!metrics) {
    return <p className="text-destructive">Failed to load metrics</p>
  }

  const arr = metrics.mrr * 12

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Metrics</h2>
        <p className="text-muted-foreground">Platform health at a glance</p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="MRR"
          value={`$${metrics.mrr.toLocaleString()}`}
          subtitle={`$${arr.toLocaleString()} ARR`}
          icon={TrendingUp}
        />
        <StatCard
          title="Total Tenants"
          value={String(metrics.totalTenants)}
          subtitle={`${metrics.activeTenants} active`}
          icon={Building2}
        />
        <StatCard
          title="New This Month"
          value={String(metrics.newThisMonth)}
          icon={UserPlus}
        />
        <StatCard
          title="Churned This Month"
          value={String(metrics.churnedThisMonth)}
          icon={UserMinus}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">MRR Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            <MrrChart data={metrics.mrrHistory} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Plan Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <PlanChart data={metrics.planDistribution} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string
  value: string
  subtitle?: string
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold">{value}</p>
            {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
          </div>
          <Icon className="h-8 w-8 text-muted-foreground/50" />
        </div>
      </CardContent>
    </Card>
  )
}
