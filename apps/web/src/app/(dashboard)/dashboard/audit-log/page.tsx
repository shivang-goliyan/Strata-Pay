'use client'

import { Fragment, useEffect, useState, useCallback } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ScrollText } from 'lucide-react'
import { fetchAuditLogs } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'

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

const actionVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  CREATE: 'default',
  UPDATE: 'secondary',
  DELETE: 'destructive',
}

export default function AuditLogPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, pages: 0 })
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // filters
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Audit Log</h2>
        <p className="text-muted-foreground">Track changes across your account</p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleFilter} className="flex flex-wrap items-end gap-3">
            <div className="w-36">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Action</label>
              <Select value={action} onValueChange={v => setAction(v === 'ALL' ? '' : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All</SelectItem>
                  <SelectItem value="CREATE">Create</SelectItem>
                  <SelectItem value="UPDATE">Update</SelectItem>
                  <SelectItem value="DELETE">Delete</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-40">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Entity Type</label>
              <Input
                value={entityType}
                onChange={e => setEntityType(e.target.value)}
                placeholder="e.g. Subscription"
              />
            </div>
            <div className="w-36">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">From</label>
              <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
            </div>
            <div className="w-36">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">To</label>
              <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary">Filter</Button>
          </form>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Timestamp</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Entity ID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                [...Array(6)].map((_, i) => (
                  <TableRow key={i}>
                    <TableCell className="px-2"><Skeleton className="h-4 w-4" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                  </TableRow>
                ))
              ) : entries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <div className="flex flex-col items-center py-12 text-center">
                      <ScrollText className="h-10 w-10 text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">No audit entries yet</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                entries.map((entry) => {
                  const expanded = expandedId === entry.id
                  const hasValues = entry.oldValues || entry.newValues
                  return (
                    <Fragment key={entry.id}>
                      <TableRow
                        className={hasValues ? 'cursor-pointer' : ''}
                        onClick={() => hasValues && toggleExpand(entry.id)}
                      >
                        <TableCell className="px-2">
                          {hasValues && (
                            expanded
                              ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
                              : <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                          {fmtTime(entry.timestamp)}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="font-mono text-xs">{entry.actorId?.slice(0, 8) ?? 'system'}</span>
                          <span className="ml-1 text-xs text-muted-foreground">({entry.actorType})</span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={actionVariant[entry.action] || 'outline'}>
                            {entry.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">{entry.entityType}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {entry.entityId.slice(0, 8)}...
                        </TableCell>
                      </TableRow>
                      {expanded && (
                        <TableRow>
                          <TableCell colSpan={6} className="bg-muted/50 p-0">
                            <div className="grid gap-4 p-4 md:grid-cols-2">
                              <DiffBlock title="Previous" data={entry.oldValues} />
                              <DiffBlock title="New" data={entry.newValues} />
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>

          {pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-sm text-muted-foreground">
                {pagination.total} entr{pagination.total !== 1 ? 'ies' : 'y'}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline" size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => load(pagination.page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm">{pagination.page} / {pagination.pages}</span>
                <Button
                  variant="outline" size="sm"
                  disabled={pagination.page >= pagination.pages}
                  onClick={() => load(pagination.page + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function DiffBlock({ title, data }: { title: string; data: Record<string, unknown> | null }) {
  if (!data || Object.keys(data).length === 0) {
    return (
      <div>
        <p className="text-xs font-medium text-muted-foreground mb-1">{title}</p>
        <pre className="rounded bg-muted p-3 text-xs text-muted-foreground">—</pre>
      </div>
    )
  }
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground mb-1">{title}</p>
      <pre className="rounded bg-muted p-3 text-xs overflow-x-auto max-h-48">
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  )
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

