'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { fetchTenant, switchIsolation, fetchIsolationStatus, ApiError } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ArrowLeft, Shield, Loader2 } from 'lucide-react'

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
        <Button variant="ghost" onClick={() => router.push('/admin/tenants')}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
        <p className="text-destructive">{error}</p>
      </div>
    )
  }

  if (!tenant) return null

  const activeSub = tenant.subscriptions[0]

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.push('/admin/tenants')}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Tenants
        </Button>
      </div>

      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{tenant.name}</h2>
          <p className="text-muted-foreground font-mono text-sm">{tenant.slug}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={tenant.status === 'ACTIVE' ? 'default' : 'destructive'}>
            {tenant.status}
          </Badge>
          <Badge variant="outline">{tenant.isolationMode}</Badge>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="users">Users ({tenant.users.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 mt-4">
          {/* Info Card */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Tenant Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <Row label="ID" value={tenant.id} mono />
                <Row label="Isolation" value={tenant.isolationMode} />
                {tenant.schemaName && <Row label="Schema" value={tenant.schemaName} mono />}
                <Row label="Stripe ID" value={tenant.stripeCustomerId || '—'} mono />
                <Row label="Created" value={new Date(tenant.createdAt).toLocaleDateString()} />
                <Row label="API Keys" value={String(tenant._count.apiKeys)} />
                <Row label="Webhooks" value={String(tenant._count.webhookEndpoints)} />
                <Row label="Audit Entries" value={String(tenant._count.auditLogs)} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Subscription</CardTitle>
              </CardHeader>
              <CardContent>
                {activeSub ? (
                  <div className="space-y-3 text-sm">
                    <Row label="Plan" value={activeSub.plan.name} />
                    <Row label="Tier" value={activeSub.plan.tier} />
                    <Row label="Price" value={`$${activeSub.plan.priceMonthly}/mo`} />
                    <Row label="Status" value={activeSub.status} />
                    <Row
                      label="Period"
                      value={`${fmtDate(activeSub.currentPeriodStart)} — ${fmtDate(activeSub.currentPeriodEnd)}`}
                    />
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">No active subscription</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Isolation upgrade */}
          {tenant.isolationMode === 'SHARED' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Isolation Mode</CardTitle>
                <CardDescription>
                  Upgrade from shared to dedicated schema isolation
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline">
                      <Shield className="mr-2 h-4 w-4" />
                      Upgrade to Dedicated
                    </Button>
                  </DialogTrigger>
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
                      <Button variant="outline" onClick={() => setUpgradeOpen(false)} disabled={upgrading}>
                        Cancel
                      </Button>
                      <Button onClick={handleUpgrade} disabled={upgrading}>
                        {upgrading ? 'Migrating...' : 'Confirm Upgrade'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="users" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Login</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tenant.users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{u.role}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.isActive ? 'default' : 'secondary'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? 'font-mono text-xs' : ''}>{value}</span>
    </div>
  )
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
