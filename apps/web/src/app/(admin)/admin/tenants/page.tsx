'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { fetchTenants } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Search, ChevronLeft, ChevronRight, ChevronRight as Arrow, Building2, TrendingUp, Users, Zap } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'

interface Tenant {
  id: string
  name: string
  slug: string
  status: string
  isolationMode: string
  stripeCustomerId: string | null
  createdAt: string
  _count: { users: number; subscriptions: number }
}

const statusBadge: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  SUSPENDED: 'bg-slate-100 text-slate-700 border-slate-200',
  CHURNED: 'bg-rose-50 text-rose-700 border-rose-100',
}

const avatarColors = [
  'bg-primary/10 text-primary',
  'bg-slate-200 text-slate-600',
  'bg-rose-100 text-rose-600',
  'bg-amber-100 text-amber-700',
]

export default function TenantsPage() {
  const router = useRouter()
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 0 })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [isolationFilter, setIsolationFilter] = useState<string>('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (page = 1) => {
    setLoading(true)
    try {
      const res = await fetchTenants({
        page,
        limit: 20,
        search: search || undefined,
        status: statusFilter || undefined,
        isolationMode: isolationFilter || undefined,
      })
      setTenants(res.data)
      setMeta(res.meta)
    } catch {
      //
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, isolationFilter])

  useEffect(() => { load(1) }, [load])

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    load(1)
  }

  function getInitials(name: string) {
    return name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Tenant Management</h1>
          <p className="text-sm text-muted-foreground mt-1">Monitor and manage individual client workspaces across the infrastructure.</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Tenants</p>
            <Users className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-bold">{loading ? '—' : meta.total.toLocaleString()}</p>
        </div>
        <div className="bg-white border rounded-lg p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Active Tenants</p>
            <TrendingUp className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-bold">{loading ? '—' : tenants.filter(t => t.status === 'ACTIVE').length}</p>
        </div>
        <div className="bg-white border rounded-lg p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Avg. Users/Tenant</p>
            <Zap className="h-5 w-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold">
            {loading ? '—' : tenants.length > 0 ? Math.round(tenants.reduce((s, t) => s + t._count.users, 0) / tenants.length) : 0}
          </p>
        </div>
      </div>

      {/* Filters */}
      <form onSubmit={handleSearch} className="bg-white border rounded-lg p-3 flex flex-wrap items-center gap-3 shadow-sm">
        <div className="flex-1 min-w-[300px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, ID or slug..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-slate-50"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter || 'ALL'} onValueChange={(v) => setStatusFilter(v === 'ALL' ? '' : v)}>
            <SelectTrigger className="w-36">
              <span className="text-muted-foreground text-[10px] uppercase tracking-wider font-bold mr-1">Status:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="SUSPENDED">Suspended</SelectItem>
              <SelectItem value="CHURNED">Churned</SelectItem>
            </SelectContent>
          </Select>
          <Select value={isolationFilter || 'ALL'} onValueChange={(v) => setIsolationFilter(v === 'ALL' ? '' : v)}>
            <SelectTrigger className="w-40">
              <span className="text-muted-foreground text-[10px] uppercase tracking-wider font-bold mr-1">Isolation:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Types</SelectItem>
              <SelectItem value="SHARED">Shared</SelectItem>
              <SelectItem value="DEDICATED">Dedicated</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" variant="secondary" size="sm">Filter</Button>
        </div>
      </form>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b">
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Name</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Slug</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Isolation</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-right">Users</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Created</th>
                <th className="px-6 py-4 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    <td className="px-6 py-4"><div className="flex items-center gap-3"><Skeleton className="h-8 w-8 rounded" /><Skeleton className="h-4 w-28" /></div></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-16" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-24" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-8 ml-auto" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-4" /></td>
                  </tr>
                ))
              ) : tenants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <Building2 className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">No tenants found</p>
                  </td>
                </tr>
              ) : (
                tenants.map((t, i) => (
                  <tr
                    key={t.id}
                    className="hover:bg-slate-50/50 cursor-pointer transition-colors group"
                    onClick={() => router.push(`/admin/tenants/${t.id}`)}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`size-8 rounded flex items-center justify-center font-bold text-xs ${avatarColors[i % avatarColors.length]}`}>
                          {getInitials(t.name)}
                        </div>
                        <span className="font-semibold text-sm">{t.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs bg-slate-100 px-2 py-1 rounded text-slate-600">{t.slug}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${statusBadge[t.status] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                        {t.status.charAt(0) + t.status.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {t.isolationMode === 'SHARED' ? 'Multi-tenant (Shared)' : 'Dedicated Instance'}
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-right">{t._count.users.toLocaleString()}</td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {new Date(t.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Arrow className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {meta.pages > 1 && (
          <div className="flex items-center justify-between border-t px-6 py-4 bg-slate-50">
            <p className="text-sm text-muted-foreground">
              Showing <span className="font-medium text-foreground">1</span> to{' '}
              <span className="font-medium text-foreground">{Math.min(meta.page * meta.limit, meta.total)}</span> of{' '}
              <span className="font-medium text-foreground">{meta.total.toLocaleString()}</span> tenants
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={meta.page <= 1} onClick={() => load(meta.page - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={meta.page >= meta.pages} onClick={() => load(meta.page + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
