'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { fetchTenant, switchIsolation, fetchIsolationStatus, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { ArrowLeft, Shield, Loader2, Info, CreditCard, Zap, ExternalLink } from 'lucide-react'

interface TenantDetail {
  id: string
  name: string
  slug: string
  status: string
  isolationMode: string
  schemaName: string | null
  stripeCustomerId: string | null
  settings: Record<string, unknown>
  createdAt: string
  updatedAt: string
  users: {
    id: string
    email: string
    role: string
    isActive: boolean
    lastLoginAt: string | null
  }[]
  subscriptions: {
    id: string
    status: string
    currentPeriodStart: string
    currentPeriodEnd: string
    plan: { name: string; tier: string; priceMonthly: number }
  }[]
  _count: { apiKeys: number; webhookEndpoints: number; auditLogs: number }
}

export default function TenantDetailPage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string

  const [tenant, setTenant] = useState<TenantDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [upgrading, setUpgrading] = useState(false)
  const [migrationStatus, setMigrationStatus] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await fetchTenant(id)
      setTenant(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load tenant')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  async function handleUpgrade() {
    setUpgrading(true)
    setMigrationStatus('queued')
    try {
      await switchIsolation(id)
      pollStatus()
    } catch (err) {
      setMigrationStatus(null)
      setUpgrading(false)
      setError(err instanceof ApiError ? err.message : 'Upgrade failed')
    }
  }

  async function pollStatus() {
    const poll = async () => {
      try {
        const status = await fetchIsolationStatus(id)
        setMigrationStatus(status.status)
        if (status.status === 'completed') {
          setUpgrading(false)
          setUpgradeOpen(false)
          load()
          return
        }
        if (status.status === 'failed') {
          setUpgrading(false)
          setError(status.failedReason || 'Migration failed')
          return
        }
        setTimeout(poll, 2000)
      } catch {
        setUpgrading(false)
      }
    }
    poll()
  }

  if (loading) {
    return <p className="text-muted-foreground">Loading tenant...</p>
  }

  if (error && !tenant) {
    return (
      <div className="space-y-4">
        <button onClick={() => router.push('/admin/tenants')} className="text-xs font-medium text-muted-foreground hover:text-primary flex items-center gap-1">
          <ArrowLeft className="h-3 w-3" /> Back to Tenants
        </button>
        <p className="text-destructive">{error}</p>
      </div>
    )
  }

  if (!tenant) return null

  const activeSub = tenant.subscriptions[0]

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <button onClick={() => router.push('/admin/tenants')} className="text-xs font-medium text-muted-foreground hover:text-primary flex items-center gap-1">
        <ArrowLeft className="h-3 w-3" /> Back to Tenants
      </button>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b pb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-3xl font-bold tracking-tight">{tenant.name}</h1>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
              tenant.isolationMode === 'SHARED' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}>
              {tenant.isolationMode === 'SHARED' ? 'Shared' : 'Dedicated'}
            </span>
          </div>
          <code className="text-sm font-mono text-muted-foreground bg-slate-100 px-2 py-1 rounded">{tenant.slug}</code>
        </div>
        <div className="flex gap-3">
          <Button variant="outline">View Logs</Button>
          <Button>Manage Resources</Button>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* Info & Subscription Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border rounded-lg p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 bg-slate-100 rounded flex items-center justify-center text-slate-600">
              <Info className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold">Tenant Info</h2>
          </div>
          <div className="space-y-0">
            <DetailRow label="Internal ID" value={tenant.id.slice(0, 16)} mono />
            <DetailRow label="Isolation Level" value={tenant.isolationMode === 'SHARED' ? 'Shared Database' : 'Dedicated Schema'} dot={tenant.isolationMode === 'SHARED' ? 'bg-blue-500' : 'bg-emerald-500'} />
            {tenant.schemaName && <DetailRow label="Schema" value={tenant.schemaName} mono />}
            <DetailRow label="Stripe ID" value={tenant.stripeCustomerId || '—'} mono link />
            <DetailRow label="Created Date" value={fmtDate(tenant.createdAt)} />
            <DetailRow label="API Keys" value={String(tenant._count.apiKeys)} />
            <DetailRow label="Webhooks" value={String(tenant._count.webhookEndpoints)} />
            <DetailRow label="Audit Entries" value={String(tenant._count.auditLogs)} last />
          </div>
        </div>

        <div className="bg-white border rounded-lg p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
              <CreditCard className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold">Subscription</h2>
          </div>
          {activeSub ? (
            <div className="space-y-0">
              <DetailRow label="Current Plan" value={activeSub.plan.name} bold />
              <DetailRow label="Tier" value={activeSub.plan.tier} />
              <DetailRow label="Base Price" value={`$${activeSub.plan.priceMonthly}/mo`} />
              <DetailRow label="Status" value={activeSub.status} />
              <DetailRow
                label="Billing Period"
                value={`${fmtDate(activeSub.currentPeriodStart)} — ${fmtDate(activeSub.currentPeriodEnd)}`}
                last
              />
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No active subscription</p>
          )}
        </div>
      </div>

      {/* Upgrade Banner */}
      {tenant.isolationMode === 'SHARED' && (
        <div className="bg-primary/5 border border-primary/20 p-6 rounded-lg flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
          <div className="flex items-start gap-4 z-10">
            <div className="h-12 w-12 bg-primary/20 rounded-full flex items-center justify-center text-primary shrink-0">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold">Upgrade to Dedicated Infrastructure</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                Isolate data from other tenants and improve performance by moving to a dedicated cluster. This tenant is currently on <strong>shared infrastructure</strong>.
              </p>
            </div>
          </div>
          <Button onClick={() => setUpgradeOpen(true)} className="gap-2 shrink-0 shadow-lg shadow-primary/20">
            <Zap className="h-4 w-4" />
            Upgrade Now
          </Button>
        </div>
      )}

      {/* Users Table */}
      <div className="space-y-4">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Users ({tenant.users.length})</h3>
        <div className="bg-white border rounded-lg overflow-hidden shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b">
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Email</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Role</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Status</th>
                <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Last Login</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tenant.users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 text-sm font-medium">{u.email}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="flex items-center gap-1.5 text-sm">
                      <span className={`h-1.5 w-1.5 rounded-full ${u.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                      {u.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upgrade Dialog */}
      <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upgrade Isolation Mode</DialogTitle>
            <DialogDescription>
              This will migrate {tenant.name} from shared RLS to a dedicated schema.
              The process runs in the background and may take a few minutes.
            </DialogDescription>
          </DialogHeader>
          {migrationStatus && (
            <div className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Status: {migrationStatus}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setUpgradeOpen(false)} disabled={upgrading}>Cancel</Button>
            <Button onClick={handleUpgrade} disabled={upgrading}>
              {upgrading ? 'Migrating...' : 'Confirm Upgrade'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DetailRow({ label, value, mono, bold, dot, link, last }: {
  label: string
  value: string
  mono?: boolean
  bold?: boolean
  dot?: string
  link?: boolean
  last?: boolean
}) {
  return (
    <div className={`flex justify-between items-center py-3 ${last ? '' : 'border-b border-slate-50'}`}>
      <span className="text-sm text-muted-foreground font-medium">{label}</span>
      <div className="flex items-center gap-1.5">
        {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
        <span className={`text-sm ${mono ? 'font-mono' : ''} ${bold ? 'font-bold uppercase tracking-wide' : 'font-medium'}`}>
          {value}
        </span>
        {link && value !== '—' && <ExternalLink className="h-3 w-3 text-primary" />}
      </div>
    </div>
  )
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
