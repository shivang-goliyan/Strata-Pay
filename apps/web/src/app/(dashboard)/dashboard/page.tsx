'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  CreditCard, Users, Key, ArrowRight, Rocket,
  CalendarClock, TrendingUp, TrendingDown, Minus,
} from 'lucide-react'
import { fetchCurrentSubscription, fetchInvoices } from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'

export default function DashboardOverview() {
  const { user } = useAuth()
  const [sub, setSub] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchCurrentSubscription()
      .then(setSub)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const displayName = user?.email?.split('@')[0] || 'there'

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Welcome back, {displayName}</h1>
        <p className="text-muted-foreground text-sm">Overview of your payment infrastructure and usage.</p>
      </div>

      {/* Subscription hero card */}
      {loading ? (
        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <div className="flex flex-col md:flex-row">
            <div className="w-full md:w-1/3 h-48 bg-primary/5" />
            <div className="p-8 flex-1 space-y-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-8 w-56" />
              <Skeleton className="h-4 w-48" />
            </div>
          </div>
        </div>
      ) : sub ? (
        <div className="bg-white border rounded-lg shadow-sm overflow-hidden">
          <div className="flex flex-col md:flex-row">
            <div className="w-full md:w-1/3 h-48 md:h-auto bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center relative overflow-hidden">
              <Rocket className="h-16 w-16 text-primary opacity-30" />
            </div>
            <div className="p-8 flex flex-col justify-center flex-1">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary mb-4 w-fit">
                {sub.status === 'ACTIVE' ? 'Active Account' : sub.status}
              </span>
              <p className="text-muted-foreground text-sm font-medium mb-1">Subscription Status</p>
              <h2 className="text-2xl font-bold mb-2">Current Plan: {sub.plan.name}</h2>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-4">
                <div className="flex items-center gap-2 text-slate-600">
                  <CalendarClock className="h-4 w-4" />
                  <p className="text-sm">
                    Next renewal: <span className="font-semibold text-foreground">{new Date(sub.currentPeriodEnd).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  </p>
                </div>
                <Button asChild>
                  <Link href="/dashboard/billing">Upgrade Plan</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Quick links */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold px-1">Quick Links</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <QuickLink href="/dashboard/billing" icon={CreditCard} title="Billing" desc="Manage payment methods and invoices." />
          <QuickLink href="/dashboard/team" icon={Users} title="Team" desc="Invite members and manage permissions." />
          <QuickLink href="/dashboard/api-keys" icon={Key} title="API Keys" desc="Access your credentials for integration." />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Volume" value="$128,430.00" change="12% vs last month" trend="up" />
        <StatCard label="Active Users" value="1,429" change="8% vs last month" trend="up" />
        <StatCard label="Fail Rate" value="0.42%" change="-2% vs last month" trend="down" />
        <StatCard label="Payouts" value="$45,210.00" change="Stable" trend="flat" />
      </div>
    </div>
  )
}

function QuickLink({ href, icon: Icon, title, desc }: {
  href: string; icon: any; title: string; desc: string
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-4 rounded-lg border bg-white p-6 hover:border-primary transition-all hover:shadow-md"
    >
      <div className="flex items-center justify-between">
        <div className="size-10 flex items-center justify-center rounded bg-slate-50 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary group-hover:translate-x-1 transition-all" />
      </div>
      <div>
        <h4 className="text-lg font-bold mb-1">{title}</h4>
        <p className="text-muted-foreground text-sm">{desc}</p>
      </div>
    </Link>
  )
}

function StatCard({ label, value, change, trend }: {
  label: string; value: string; change: string; trend: 'up' | 'down' | 'flat'
}) {
  return (
    <div className="bg-white p-5 border rounded-lg">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className="text-xl font-bold mt-1">{value}</p>
      <div className={`flex items-center gap-1 text-xs mt-2 font-medium ${
        trend === 'up' ? 'text-emerald-500' : trend === 'down' ? 'text-emerald-500' : 'text-slate-400'
      }`}>
        {trend === 'up' && <TrendingUp className="h-3.5 w-3.5" />}
        {trend === 'down' && <TrendingDown className="h-3.5 w-3.5" />}
        {trend === 'flat' && <Minus className="h-3.5 w-3.5" />}
        {change}
      </div>
    </div>
  )
}
