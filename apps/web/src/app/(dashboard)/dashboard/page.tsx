'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CreditCard, Users, Key, ArrowRight } from 'lucide-react'
import { fetchCurrentSubscription } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  ACTIVE: 'default',
  TRIALING: 'secondary',
  PAST_DUE: 'destructive',
  CANCELED: 'destructive',
}

export default function DashboardOverview() {
  const [sub, setSub] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchCurrentSubscription()
      .then(setSub)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Overview</h2>
        <p className="text-muted-foreground">Your account at a glance</p>
      </div>

      {loading ? (
        <Card>
          <CardHeader><Skeleton className="h-4 w-32" /></CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="text-right space-y-2">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-3 w-28" />
            </div>
          </CardContent>
        </Card>
      ) : sub ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Current Plan</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-semibold">{sub.plan.name}</p>
              <p className="text-sm text-muted-foreground">
                ${sub.plan.priceMonthly.toFixed(2)}/{sub.plan.interval === 'ANNUAL' ? 'yr' : 'mo'}
              </p>
            </div>
            <div className="text-right space-y-1">
              <Badge variant={statusVariant[sub.status] || 'outline'}>{sub.status}</Badge>
              <p className="text-xs text-muted-foreground">
                Renews {new Date(sub.currentPeriodEnd).toLocaleDateString()}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <QuickLink href="/dashboard/billing" icon={CreditCard} title="Billing" desc="Plans, invoices & payments" />
        <QuickLink href="/dashboard/team" icon={Users} title="Team" desc="Members & invitations" />
        <QuickLink href="/dashboard/api-keys" icon={Key} title="API Keys" desc="Manage access tokens" />
      </div>
    </div>
  )
}

function QuickLink({ href, icon: Icon, title, desc }: {
  href: string; icon: any; title: string; desc: string
}) {
  return (
    <Link href={href}>
      <Card className="group hover:border-primary/40 transition-colors cursor-pointer">
        <CardContent className="pt-6 flex items-start gap-4">
          <Icon className="h-5 w-5 text-muted-foreground mt-0.5" />
          <div className="flex-1">
            <p className="font-medium">{title}</p>
            <p className="text-xs text-muted-foreground">{desc}</p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity mt-1" />
        </CardContent>
      </Card>
    </Link>
  )
}
