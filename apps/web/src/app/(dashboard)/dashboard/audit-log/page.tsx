'use client'

import { Fragment, useEffect, useState, useCallback } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ScrollText, Filter, Copy } from 'lucide-react'
import { fetchAuditLogs } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/lib/toast'

interface AuditEntry {
  id: string
  actorId: string | null
  actorType: string
  action: string
  entityType: string
  entityId: string
  oldValues: Record<string, unknown> | null
  newValues: Record<string, unknown> | null
  metadata: Record<string, unknown>
  timestamp: string
}

const actionColors: Record<string, string> = {
  CREATE: 'bg-emerald-100 text-emerald-700',
  UPDATE: 'bg-blue-100 text-blue-700',
  DELETE: 'bg-red-100 text-red-700',
}

export default function AuditLogPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, pages: 0 })
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const load = useCallback(async (page = 1) => {
    setLoading(true)
    try {
      const res = await fetchAuditLogs({
        page,
        limit: 25,
        action: action || undefined,
        entityType: entityType || undefined,
        from: dateFrom || undefined,
        to: dateTo || undefined,
      })
      setEntries(res.data)
      setPagination(res.pagination)
    } catch {
      //
    } finally {
      setLoading(false)
    }
  }, [action, entityType, dateFrom, dateTo])

  useEffect(() => { load(1) }, [load])

  function handleFilter(e: React.FormEvent) {
    e.preventDefault()
    load(1)
  }

  function toggleExpand(id: string) {
    setExpandedId(prev => prev === id ? null : id)
  }

  function copyJson(entry: AuditEntry) {
    navigator.clipboard.writeText(JSON.stringify(entry, null, 2))
    toast('Copied to clipboard', 'success')
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">System Audit Log</h1>
        <p className="mt-1 text-sm text-muted-foreground">Review detailed history of administrative actions, API calls, and security events.</p>
      </div>

      {/* Filters */}
      <form onSubmit={handleFilter} className="bg-white border rounded-lg p-5 flex flex-wrap items-end gap-4">
        <div className="w-36">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">Action Type</label>
          <Select value={action || 'ALL'} onValueChange={v => setAction(v === 'ALL' ? '' : v)}>
            <SelectTrigger><SelectValue placeholder="All Actions" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Actions</SelectItem>
              <SelectItem value="CREATE">Create</SelectItem>
              <SelectItem value="UPDATE">Update</SelectItem>
              <SelectItem value="DELETE">Delete</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="w-40">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">Entity Type</label>
          <Select value={entityType || 'ALL'} onValueChange={v => setEntityType(v === 'ALL' ? '' : v)}>
            <SelectTrigger><SelectValue placeholder="All Entities" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Entities</SelectItem>
              <SelectItem value="User">User</SelectItem>
              <SelectItem value="Subscription">Subscription</SelectItem>
              <SelectItem value="ApiKey">API Key</SelectItem>
              <SelectItem value="Webhook">Webhook</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="w-56">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">Date Range</label>
          <div className="flex gap-2">
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="text-xs" />
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="text-xs" />
          </div>
        </div>
        <Button type="submit" className="gap-2 ml-auto">
          <Filter className="h-4 w-4" />
          Apply Filters
        </Button>
      </form>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="w-10 px-4 py-4 border-b" />
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Timestamp</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Action</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Entity ID</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Operator</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    <td className="px-4 py-4"><Skeleton className="h-4 w-4" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-32" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-5 w-16" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-24" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-16 ml-auto" /></td>
                  </tr>
                ))
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <ScrollText className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">No audit entries found</p>
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const expanded = expandedId === entry.id
                  const hasValues = entry.oldValues || entry.newValues
                  return (
                    <Fragment key={entry.id}>
                      <tr
                        className={`hover:bg-slate-50/50 transition-colors ${hasValues ? 'cursor-pointer' : ''}`}
                        onClick={() => hasValues && toggleExpand(entry.id)}
                      >
                        <td className="px-4 py-4">
                          {hasValues && (
                            expanded
                              ? <ChevronUp className="h-4 w-4 text-slate-400" />
                              : <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm text-muted-foreground whitespace-nowrap font-mono text-xs">
                          {fmtTime(entry.timestamp)}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${actionColors[entry.action] || 'bg-slate-100 text-slate-600'}`}>
                            {entry.action}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-primary font-mono text-sm">
                            {entry.entityType.toLowerCase()}_{entry.entityId.slice(0, 8)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-full bg-slate-100 border border-slate-200" />
                            <span className="text-sm">
                              {entry.actorType === 'SYSTEM' ? 'System Process' : entry.actorId?.slice(0, 12) || 'Unknown'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="flex items-center justify-end gap-1.5 text-sm">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            <span className="text-emerald-600 font-medium">Success</span>
                          </span>
                        </td>
                      </tr>
                      {expanded && (
                        <tr>
                          <td colSpan={6} className="bg-slate-50/50 px-6 py-6">
                            <div className="grid gap-6 md:grid-cols-2 mb-4">
                              <DiffBlock title="Previous State" data={entry.oldValues} />
                              <DiffBlock title="New State" data={entry.newValues} />
                            </div>
                            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                              <div className="flex gap-6 text-xs">
                                {'ip' in entry.metadata && (
                                  <div>
                                    <span className="font-semibold uppercase tracking-wider text-muted-foreground">IP Address</span>
                                    <p className="font-mono mt-0.5">{String(entry.metadata.ip)}</p>
                                  </div>
                                )}
                                {'userAgent' in entry.metadata && (
                                  <div>
                                    <span className="font-semibold uppercase tracking-wider text-muted-foreground">User Agent</span>
                                    <p className="font-mono mt-0.5 truncate max-w-xs">{String(entry.metadata.userAgent)}</p>
                                  </div>
                                )}
                              </div>
                              <button
                                onClick={(e) => { e.stopPropagation(); copyJson(entry) }}
                                className="text-primary text-sm font-medium flex items-center gap-1.5 hover:underline"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                Copy Raw JSON
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t px-6 py-4">
            <p className="text-sm text-muted-foreground">
              Showing {((pagination.page - 1) * pagination.limit) + 1} to{' '}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
              {pagination.total.toLocaleString()} events
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" disabled={pagination.page >= pagination.pages} onClick={() => load(pagination.page + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function DiffBlock({ title, data }: { title: string; data: Record<string, unknown> | null }) {
  if (!data || Object.keys(data).length === 0) {
    return (
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">{title}</p>
        <pre className="rounded-lg bg-slate-900 text-slate-300 p-4 text-xs font-mono">—</pre>
      </div>
    )
  }
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">{title}</p>
      <pre className="rounded-lg bg-slate-900 text-slate-300 p-4 text-xs font-mono overflow-x-auto max-h-52">
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  )
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  return d.toISOString().replace('T', '  ').slice(0, 21)
}
