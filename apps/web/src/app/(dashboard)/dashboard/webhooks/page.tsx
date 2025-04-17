'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus, Copy, Check, Trash2, Webhook, MoreVertical, Zap } from 'lucide-react'
import { fetchWebhooks, createWebhook, deleteWebhook, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

interface WebhookEndpoint {
  id: string
  url: string
  events: string[]
  isActive: boolean
  createdAt: string
}

const WEBHOOK_EVENTS = [
  'subscription.created', 'subscription.updated', 'subscription.canceled',
  'plan.changed', 'invoice.created', 'invoice.paid', 'invoice.failed',
  'member.invited', 'member.removed',
]

export default function WebhooksPage() {
  const router = useRouter()
  const { user } = useAuth()
  const canWrite = user?.role === 'TENANT_ADMIN'

  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([])
  const [loading, setLoading] = useState(true)

  const [createOpen, setCreateOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>([])
  const [creating, setCreating] = useState(false)

  const [secret, setSecret] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<WebhookEndpoint | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setEndpoints(await fetchWebhooks())
    } catch {
      //
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function toggleEvent(ev: string) {
    setEvents(prev => prev.includes(ev) ? prev.filter(e => e !== ev) : [...prev, ev])
  }

  function selectAll() {
    setEvents(events.length === WEBHOOK_EVENTS.length ? [] : [...WEBHOOK_EVENTS])
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!events.length) {
      toast('Select at least one event', 'error')
      return
    }
    setCreating(true)
    try {
      const result = await createWebhook({ url, events })
      setSecret(result.secret)
      setCreateOpen(false)
      setUrl('')
      setEvents([])
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create webhook', 'error')
    } finally {
      setCreating(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteWebhook(deleteTarget.id)
      toast('Webhook deleted', 'success')
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to delete webhook', 'error')
    } finally {
      setDeleting(false)
    }
  }

  function copySecret() {
    if (!secret) return
    navigator.clipboard.writeText(secret)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const activeCount = endpoints.filter(e => e.isActive).length

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Webhooks</h1>
          <p className="mt-1 text-sm text-muted-foreground">Receive real-time notifications when events happen in your account.</p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" className="gap-2">
            <Zap className="h-4 w-4" />
            Test Webhook
          </Button>
          {canWrite && (
            <Button onClick={() => setCreateOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              Add Endpoint
            </Button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 border rounded-lg">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Endpoints</p>
          <p className="text-2xl font-bold mt-1">{loading ? '—' : endpoints.length}</p>
        </div>
        <div className="bg-white p-5 border rounded-lg">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Success Rate (24h)</p>
          <p className="text-2xl font-bold mt-1 text-emerald-600">99.8%</p>
        </div>
        <div className="bg-white p-5 border rounded-lg">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Deliveries</p>
          <p className="text-2xl font-bold mt-1">45.2k</p>
        </div>
      </div>

      {/* Endpoints table */}
      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Endpoint URL</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Enabled Events</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Status</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Last Delivery</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [...Array(3)].map((_, i) => (
                  <tr key={i}>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-48" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-32" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-16" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-6 ml-auto" /></td>
                  </tr>
                ))
              ) : endpoints.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <Webhook className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">No webhook endpoints yet</p>
                    {canWrite && (
                      <Button size="sm" className="mt-3" onClick={() => setCreateOpen(true)}>
                        Add your first endpoint
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                endpoints.map((ep) => (
                  <tr key={ep.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <button
                        onClick={() => router.push(`/dashboard/webhooks/${ep.id}`)}
                        className="text-left hover:text-primary transition-colors"
                      >
                        <p className="font-semibold text-sm">{new URL(ep.url).hostname}</p>
                        <p className="text-xs text-muted-foreground font-mono">{ep.url}</p>
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {ep.events.slice(0, 2).map(ev => (
                          <span key={ev} className="inline-flex rounded px-2 py-0.5 text-[10px] font-medium bg-primary/10 text-primary">
                            {ev}
                          </span>
                        ))}
                        {ep.events.length > 2 && (
                          <span className="inline-flex rounded px-2 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-600">
                            +{ep.events.length - 2} more
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`flex items-center gap-1.5 text-sm font-medium ${ep.isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                        <span className={`h-2 w-2 rounded-full ${ep.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                        {ep.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {new Date(ep.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {canWrite && (
                        <button
                          className="text-slate-400 hover:text-slate-600 transition-colors"
                          onClick={() => setDeleteTarget(ep)}
                        >
                          <MoreVertical className="h-5 w-5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && endpoints.length > 0 && (
          <div className="flex items-center justify-between border-t px-6 py-4">
            <p className="text-sm text-muted-foreground">
              Showing {endpoints.length} of {endpoints.length} endpoints
            </p>
          </div>
        )}
      </div>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Add New Endpoint</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2">Endpoint URL</label>
              <Input
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="https://your-site.com/webhooks"
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium">Events to send</label>
                <button type="button" className="text-xs text-primary font-medium hover:underline" onClick={selectAll}>
                  {events.length === WEBHOOK_EVENTS.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WEBHOOK_EVENTS.map(ev => (
                  <label key={ev} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={events.includes(ev)}
                      onChange={() => toggleEvent(ev)}
                      className="rounded border-gray-300"
                    />
                    {ev}
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating} className="w-full sm:w-auto">
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add Endpoint
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Secret reveal */}
      <Dialog open={!!secret} onOpenChange={() => { setSecret(null); setCopied(false) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Webhook Secret</DialogTitle>
            <DialogDescription>Save this secret now. It will not be shown again.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded bg-muted p-3 text-sm font-mono break-all select-all">{secret}</code>
            <Button variant="outline" size="sm" onClick={copySecret}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => { setSecret(null); setCopied(false) }}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Webhook</DialogTitle>
            <DialogDescription>
              Delete endpoint for <strong className="break-all">{deleteTarget?.url}</strong>? Pending deliveries will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
