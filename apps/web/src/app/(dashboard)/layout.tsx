'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard, CreditCard, Users, Key,
  Webhook, ScrollText, LogOut, Search, Bell, ArrowUpCircle,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { fetchMyTenant, fetchCurrentSubscription } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { LogoIcon } from '@/components/logo'

const navItems = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
  { href: '/dashboard/team', label: 'Team', icon: Users },
  { href: '/dashboard/api-keys', label: 'API Keys', icon: Key },
  { href: '/dashboard/webhooks', label: 'Webhooks', icon: Webhook },
  { href: '/dashboard/audit-log', label: 'Audit Log', icon: ScrollText },
]

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { user, loading, logout } = useAuth()
  const [tenantName, setTenantName] = useState<string | null>(null)
  const [planName, setPlanName] = useState<string | null>(null)

  useEffect(() => {
    fetchMyTenant().then(t => setTenantName(t.name)).catch(() => {})
    fetchCurrentSubscription()
      .then(s => setPlanName(s.plan.name))
      .catch(() => {})
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    )
  }

  const initials = user?.email
    ? user.email.slice(0, 2).toUpperCase()
    : '??'

  return (
    <div className="flex min-h-screen">
      <aside className="w-64 bg-sidebar text-sidebar-foreground flex flex-col fixed inset-y-0 z-50">
        <div className="p-6">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded bg-primary flex items-center justify-center">
              <LogoIcon className="h-5 w-5 text-white" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-white text-base font-bold leading-none">StrataPay</h1>
              <p className="text-slate-400 text-xs mt-1">{tenantName || 'Dashboard'}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-1 mt-4">
          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition-all',
                  active
                    ? 'bg-primary/20 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                )}
              >
                <item.icon className={cn('h-4 w-4', active && 'text-primary')} />
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="bg-slate-800/50 p-4 rounded mb-4">
            <p className="text-xs text-slate-400 mb-2">
              Current Plan: {planName || 'Free'}
            </p>
            <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
              <div className="bg-primary h-full w-3/4" />
            </div>
            <p className="text-[10px] text-slate-500 mt-2 text-right">7,500 / 10,000 requests</p>
          </div>
          <Button
            asChild
            className="w-full bg-primary hover:bg-primary/90 text-white"
          >
            <Link href="/dashboard/billing">
              <ArrowUpCircle className="mr-2 h-4 w-4" />
              Upgrade Plan
            </Link>
          </Button>
        </div>
      </aside>

      <main className="flex-1 ml-64 min-h-screen">
        <header className="h-16 bg-white border-b flex items-center justify-between px-8 sticky top-0 z-40">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 h-4 w-4" />
              <input
                className="pl-10 pr-4 py-1.5 bg-slate-50 border border-slate-200 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary outline-none w-64"
                placeholder="Search transactions..."
                type="text"
              />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button className="p-2 text-slate-400 hover:text-slate-600 transition-colors">
              <Bell className="h-5 w-5" />
            </button>
            <div className="h-8 w-px bg-slate-200" />
            <button
              onClick={logout}
              className="flex items-center gap-3 group"
              title="Log out"
            >
              <div className="size-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600 border border-slate-200">
                {initials}
              </div>
              <span className="text-sm font-medium text-slate-700 group-hover:text-primary transition-colors">
                {user?.email?.split('@')[0] || 'User'}
              </span>
            </button>
          </div>
        </header>

        <div className="p-8 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  )
}
