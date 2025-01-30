'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, RotateCw } from 'lucide-react'
import { fetchDeliveries, fetchWebhooks, retryDelivery, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'

interface Delivery {
  id: string
  event: string
  status: string
  httpStatus: number | null
  attempts: number
  lastAttemptAt: string | null
  createdAt: string
}

const deliveryVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  DELIVERED: 'default',
  PENDING: 'outline',
  FAILED: 'destructive',
  DEAD_LETTER: 'destructive',
}

export default function WebhookDeliveriesPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const canWrite = user?.role === 'TENANT_ADMIN'

  const [endpointUrl, setEndpointUrl] = useState<string>('')
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [loading, setLoading] = useState(true)
  const [retrying, setRetrying] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [del, endpoints] = await Promise.all([
        fetchDeliveries(params.id),
        fetchWebhooks(),
      ])
      setDeliveries(del)
      const ep = endpoints.find(e => e.id === params.id)
      if (ep) setEndpointUrl(ep.url)
    } catch {
      //
    } finally {
      setLoading(false)
    }
  }, [params.id])

  useEffect(() => { load() }, [load])

  async function handleRetry(deliveryId: string) {
    setRetrying(deliveryId)
    try {
      await retryDelivery(params.id, deliveryId)
      toast('Retry queued', 'success')
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Retry failed', 'error')
    } finally {
      setRetrying(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="mb-2" onClick={() => router.push('/dashboard/webhooks')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Webhooks
        </Button>
        <h2 className="text-2xl font-bold tracking-tight">Delivery Log</h2>
        {endpointUrl && (
          <p className="text-sm text-muted-foreground font-mono truncate">{endpointUrl}</p>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>HTTP</TableHead>
                <TableHead>Attempts</TableHead>
                <TableHead>Last Attempt</TableHead>
                <TableHead>Created</TableHead>
                {canWrite && <TableHead className="w-16" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-10" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-6" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    {canWrite && <TableCell><Skeleton className="h-4 w-8" /></TableCell>}
                  </TableRow>
                ))
              ) : deliveries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canWrite ? 7 : 6}>
                    <div className="flex flex-col items-center py-12 text-center">
                      <RotateCw className="h-10 w-10 text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">No deliveries yet</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                deliveries.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{d.event}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={deliveryVariant[d.status] || 'outline'}>{d.status}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {d.httpStatus ?? '—'}
                    </TableCell>
                    <TableCell className="text-sm">{d.attempts}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {d.lastAttemptAt ? fmtTime(d.lastAttemptAt) : '—'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {fmtTime(d.createdAt)}
                    </TableCell>
                    {canWrite && (
                      <TableCell>
                        {(d.status === 'FAILED' || d.status === 'DEAD_LETTER') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={retrying === d.id}
                            onClick={() => handleRetry(d.id)}
                          >
                            {retrying === d.id
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <RotateCw className="h-4 w-4 text-muted-foreground" />}
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}
