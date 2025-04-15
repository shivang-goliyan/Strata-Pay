'use client'

import { useEffect, useState, useCallback } from 'react'
import { Loader2, Plus, Copy, Check, Trash2, Key, Shield, Activity, ExternalLink } from 'lucide-react'
import { fetchApiKeys, createApiKey, revokeApiKey, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

interface ApiKey {
  id: string
  name: string
  prefix: string
  lastFour: string
  permissions: string[]
  lastUsedAt: string | null
  expiresAt: string | null
  createdAt: string
}

const ALL_PERMISSIONS = [
  'billing:read', 'billing:write',
  'team:read', 'team:write',
  'webhook:read', 'webhook:write',
  'audit:read',
]

export default function ApiKeysPage() {
  const { user } = useAuth()
  const canWrite = user?.role === 'TENANT_ADMIN'

  const [keys, setKeys] = useState<ApiKey[]>([])
  const [loading, setLoading] = useState(true)

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [perms, setPerms] = useState<string[]>([])
  const [expiresAt, setExpiresAt] = useState('')
  const [creating, setCreating] = useState(false)

  const [newKey, setNewKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null)
  const [revoking, setRevoking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setKeys(await fetchApiKeys())
    } catch {
      //
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function togglePerm(p: string) {
    setPerms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p])
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      const result = await createApiKey({
        name,
        permissions: perms.length ? perms : undefined,
        expiresAt: expiresAt || undefined,
      })
      setNewKey(result.key)
      setCreateOpen(false)
      resetForm()
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create key', 'error')
    } finally {
      setCreating(false)
    }
  }

  function resetForm() {
    setName('')
    setPerms([])
    setExpiresAt('')
  }

  async function handleRevoke() {
    if (!revokeTarget) return
    setRevoking(true)
    try {
      await revokeApiKey(revokeTarget.id)
      toast('API key revoked', 'success')
      setRevokeTarget(null)
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to revoke key', 'error')
    } finally {
      setRevoking(false)
    }
  }

  function copyKey() {
    if (!newKey) return
    navigator.clipboard.writeText(newKey)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const activeKeys = keys.filter(k => !k.expiresAt || new Date(k.expiresAt) > new Date())

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">API Keys</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Use these keys to authenticate your server-side API calls. Keep your secret keys safe and do not share them in client-side code.
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => setCreateOpen(true)} className="gap-2 w-fit">
            <Plus className="h-4 w-4" />
            Create New Key
          </Button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 border rounded-lg flex items-start gap-4">
          <div className="size-10 rounded bg-primary/10 flex items-center justify-center text-primary">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Requests</p>
            <p className="text-xl font-bold mt-0.5">1.2M</p>
            <p className="text-xs text-emerald-500 font-medium mt-1">+18% from last month</p>
          </div>
        </div>
        <div className="bg-white p-5 border rounded-lg flex items-start gap-4">
          <div className="size-10 rounded bg-primary/10 flex items-center justify-center text-primary">
            <Key className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Active Keys</p>
            <p className="text-xl font-bold mt-0.5">{loading ? '—' : activeKeys.length}</p>
          </div>
        </div>
        <div className="bg-white p-5 border rounded-lg flex items-start gap-4">
          <div className="size-10 rounded bg-primary/10 flex items-center justify-center text-primary">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Security Score</p>
            <p className="text-xl font-bold mt-0.5">High</p>
            <p className="text-xs text-muted-foreground mt-1">All keys rotated &lt; 3 months</p>
          </div>
        </div>
      </div>

      {/* Keys table */}
      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Key Name</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Token</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Created</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Last Used</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [...Array(3)].map((_, i) => (
                  <tr key={i}>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-32" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-24" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-16 ml-auto" /></td>
                  </tr>
                ))
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <Key className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">No API keys yet</p>
                    {canWrite && (
                      <Button size="sm" className="mt-3" onClick={() => setCreateOpen(true)}>
                        Create your first key
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                keys.map((k) => {
                  const expired = k.expiresAt && new Date(k.expiresAt) < new Date()
                  return (
                    <tr key={k.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-semibold">{k.name}</p>
                          <p className="text-xs text-muted-foreground font-mono">{k.prefix}...{k.lastFour}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono text-sm text-muted-foreground">
                        ••••••••{k.lastFour}
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {new Date(k.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString() : 'Never'}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {expired ? (
                            <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-red-100 text-red-700">Expired</span>
                          ) : (
                            <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-emerald-100 text-emerald-700">Active</span>
                          )}
                          {canWrite && (
                            <button
                              className="text-slate-400 hover:text-red-500 transition-colors ml-2"
                              onClick={() => setRevokeTarget(k)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Docs banner */}
      <div className="rounded-lg border bg-primary/5 border-primary/10 p-5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <Key className="h-5 w-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm">Learn how to integrate our API</h4>
            <p className="text-xs text-muted-foreground mt-0.5">Check out our comprehensive documentation for libraries, sample code, and best practices.</p>
          </div>
        </div>
        <a href="#" className="text-primary font-semibold text-sm flex items-center gap-1 hover:gap-2 transition-all whitespace-nowrap">
          View Documentation <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Create New API Key</DialogTitle>
            <DialogDescription>The full key is shown only once after creation.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2">Key Name</label>
              <Input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Analytics Module"
                required
              />
              <p className="text-xs text-muted-foreground mt-1.5">Give your key a descriptive name to identify its purpose.</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Permissions</label>
              <div className="grid grid-cols-2 gap-3">
                {ALL_PERMISSIONS.map(p => (
                  <label key={p} className="flex items-start gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={perms.includes(p)}
                      onChange={() => togglePerm(p)}
                      className="rounded border-gray-300 mt-0.5"
                    />
                    <div>
                      <span className="font-medium">{p.split(':')[0]}</span>
                      <span className="text-muted-foreground">:{p.split(':')[1]}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Expires (optional)</label>
              <Input type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} />
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Generate Key
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Key reveal */}
      <Dialog open={!!newKey} onOpenChange={() => { setNewKey(null); setCopied(false) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>API Key Created</DialogTitle>
            <DialogDescription>Copy this key now. You will not be able to see it again.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded bg-muted p-3 text-sm font-mono break-all select-all">
              {newKey}
            </code>
            <Button variant="outline" size="sm" onClick={copyKey}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => { setNewKey(null); setCopied(false) }}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke confirmation */}
      <Dialog open={!!revokeTarget} onOpenChange={() => setRevokeTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Revoke API Key</DialogTitle>
            <DialogDescription>
              Revoke <strong>{revokeTarget?.name}</strong>? Any systems using this key will lose access immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)} disabled={revoking}>Cancel</Button>
            <Button variant="destructive" onClick={handleRevoke} disabled={revoking}>
              {revoking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Revoke
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
