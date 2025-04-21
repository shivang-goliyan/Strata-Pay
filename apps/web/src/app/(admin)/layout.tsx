'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Building2, BarChart3, LogOut, Bell, Search, AtSign } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { LogoIcon } from '@/components/logo'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const navItems = [
  { href: '/admin/tenants', label: 'Tenants', icon: Building2 },
  { href: '/admin/metrics', label: 'Metrics', icon: BarChart3 },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { user, loading, logout } = useAuth('SUPER_ADMIN')

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    )
  }

  const pageTitle = navItems.find(n => pathname.startsWith(n.href))?.label || 'Admin'

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="flex h-full w-64 flex-col bg-gray-900 text-slate-100 flex-shrink-0">
        <div className="flex flex-col h-full justify-between p-4">
          <div className="flex flex-col gap-8">
            <div className="flex items-center gap-3 px-2 py-4">
              <div className="bg-primary flex items-center justify-center rounded-lg size-10 text-white">
                <LogoIcon className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <h1 className="text-white text-lg font-bold leading-tight tracking-tight">StrataPay</h1>
                <p className="text-slate-400 text-xs font-medium">Admin Portal</p>
              </div>
            </div>

            <nav className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active = pathname.startsWith(item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors',
                      active
                        ? 'bg-primary text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    )}
                  >
                    <item.icon className="h-5 w-5" />
                    {item.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-800 pt-4">
            <div className="flex items-center gap-3 px-3 py-2">
              <AtSign className="h-4 w-4 text-slate-400" />
              <p className="text-slate-300 text-xs font-medium truncate">{user?.email}</p>
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-400 transition-colors w-full text-left text-sm font-semibold"
            >
              <LogOut className="h-5 w-5" />
              Log out
            </button>
          </div>
        </div>
      </aside>

      <main className="flex flex-1 flex-col overflow-y-auto">
        <header className="flex h-16 items-center justify-between border-b bg-white px-8 flex-shrink-0">
          <h2 className="text-xl font-bold tracking-tight">{pageTitle}</h2>
          <div className="flex items-center gap-4">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search..." className="pl-9 w-64 bg-slate-50 border-slate-200" />
            </div>
            <Button variant="outline" size="icon" className="h-10 w-10">
              <Bell className="h-4 w-4" />
            </Button>
            <div className="h-8 w-px bg-slate-200" />
            <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-xs">
              {user?.email?.slice(0, 2).toUpperCase() || 'AD'}
            </div>
          </div>
        </header>

        <div className="flex-1 p-8 bg-slate-50/50">
          {children}
        </div>
      </main>
    </div>
  )
}
