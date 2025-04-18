'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, RotateCw, Copy, Check, Download, ChevronRight } from 'lucide-react'
import { fetchDeliveries, fetchWebhooks, retryDelivery, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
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

const statusStyle: Record<string, string> = {
  DELIVERED: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-100 text-amber-700 border-amber-200',
  FAILED: 'bg-red-100 text-red-700 border-red-200',
  DEAD_LETTER: 'bg-red-100 text-red-700 border-red-200',
}

const httpLabel: Record<number, string> = {
  200: 'OK', 201: 'Created', 204: 'No Content',
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
  404: 'Not Found', 500: 'Server Error', 502: 'Bad Gateway', 504: 'Timeout',
}

export default function WebhookDeliveriesPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const canWrite = user?.role === 'TENANT_ADMIN'

  const [endpointUrl, setEndpointUrl] = useState('')
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [loading, setLoading] = useState(true)
  const [retrying, setRetrying] = useState<string | null>(null)
  const [copiedPayload, setCopiedPayload] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [del, endpoints] = await Promise.all([
        fetchDeliveries(params.id),
        fetchWebhooks(),
      ])
      setDeliveries(del)
      const ep = endpoints.find((e: { id: string; url: string }) => e.id === params.id)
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

  function copyPayload() {
    const payload = JSON.stringify(samplePayload, null, 2)
    navigator.clipboard.writeText(payload)
    setCopiedPayload(true)
    setTimeout(() => setCopiedPayload(false), 2000)
  }

  const latest = deliveries[0]
  const delivered = deliveries.filter(d => d.status === 'DELIVERED').length
  const failed = deliveries.filter(d => d.status === 'FAILED' || d.status === 'DEAD_LETTER').length

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <button onClick={() => router.push('/dashboard/webhooks')} className="text-muted-foreground hover:text-primary transition-colors">
          Webhooks
        </button>
        <ChevronRight className="h-3 w-3 text-muted-foreground" />
        <span className="font-medium">Delivery Details</span>
      </div>

      {/* Header */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">Webhook Delivery Detail</h1>
          {endpointUrl && (
            <code className="text-sm text-muted-foreground bg-slate-100 px-2 py-0.5 rounded font-mono w-fit">{endpointUrl}</code>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2">
            <Download className="h-4 w-4" />
            Export Log
          </Button>
          {canWrite && latest && (latest.status === 'FAILED' || latest.status === 'DEAD_LETTER') && (
            <Button className="gap-2" onClick={() => handleRetry(latest.id)} disabled={retrying === latest.id}>
              {retrying === latest.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />}
              Retry Webhook
            </Button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 border rounded-lg shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</p>
          <div className="flex items-center gap-2 mt-1">
            {latest && (
              <>
                <span className={`h-2 w-2 rounded-full ${latest.status === 'DELIVERED' ? 'bg-emerald-500' : latest.status === 'PENDING' ? 'bg-amber-500' : 'bg-red-500'}`} />
                <p className="text-2xl font-bold">{loading ? '—' : latest.status === 'DELIVERED' ? 'Delivered' : latest.status === 'PENDING' ? 'Pending' : 'Failed'}</p>
              </>
            )}
            {!latest && <p className="text-2xl font-bold">{loading ? '—' : 'No Data'}</p>}
          </div>
        </div>
        <div className="bg-white p-5 border rounded-lg shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">HTTP Code</p>
          <p className="text-2xl font-bold mt-1">
            {loading ? '—' : latest?.httpStatus ? (
              <>{latest.httpStatus} <span className="text-lg font-medium text-muted-foreground">{httpLabel[latest.httpStatus] || ''}</span></>
            ) : '—'}
          </p>
        </div>
        <div className="bg-white p-5 border rounded-lg shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Delivery Rate</p>
          <p className="text-2xl font-bold mt-1">
            {loading ? '—' : deliveries.length > 0 ? `${delivered}/${deliveries.length}` : '0/0'}
            {!loading && failed > 0 && <span className="text-sm font-medium text-red-500 ml-2">({failed} failed)</span>}
          </p>
        </div>
      </div>

      {/* Delivery Attempt Log */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">Delivery Attempt Log</h2>
          {latest?.lastAttemptAt && (
            <p className="text-xs text-muted-foreground">Last attempted {new Date(latest.lastAttemptAt).toLocaleString()}</p>
          )}
        </div>
        <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50">
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Timestamp</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Event Type</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Status</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">HTTP Code</th>
                  {canWrite && <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  [...Array(4)].map((_, i) => (
                    <tr key={i}>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-32" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-5 w-28" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-5 w-20" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-16" /></td>
                      {canWrite && <td className="px-6 py-4"><Skeleton className="h-4 w-12 ml-auto" /></td>}
                    </tr>
                  ))
                ) : deliveries.length === 0 ? (
                  <tr>
                    <td colSpan={canWrite ? 5 : 4} className="px-6 py-12 text-center">
                      <RotateCw className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">No deliveries yet</p>
                    </td>
                  </tr>
                ) : (
                  deliveries.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4 text-sm text-muted-foreground">{fmtTime(d.createdAt)}</td>
                      <td className="px-6 py-4">
                        <code className="font-mono text-xs bg-slate-100 text-slate-800 px-2 py-1 rounded">{d.event}</code>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${statusStyle[d.status] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                          {d.status === 'DELIVERED' ? 'Delivered' : d.status === 'PENDING' ? 'Pending' : d.status === 'DEAD_LETTER' ? 'Dead Letter' : 'Failed'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm font-medium">
                        {d.httpStatus ? `${d.httpStatus} ${httpLabel[d.httpStatus] || ''}` : '—'}
                      </td>
                      {canWrite && (
                        <td className="px-6 py-4 text-right">
                          {(d.status === 'FAILED' || d.status === 'DEAD_LETTER') && (
                            <button
                              className="text-primary hover:bg-primary/10 px-3 py-1 rounded text-xs font-bold transition-colors"
                              onClick={() => handleRetry(d.id)}
                              disabled={retrying === d.id}
                            >
                              {retrying === d.id ? 'Retrying...' : 'Retry'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {!loading && deliveries.length > 0 && (
            <div className="flex items-center justify-between border-t px-6 py-4 bg-slate-50">
              <span className="text-xs text-muted-foreground">Showing {deliveries.length} of {deliveries.length} attempts</span>
            </div>
          )}
        </div>
      </div>

      {/* Payload Inspector */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight">Payload Details</h2>
        <div className="rounded-lg overflow-hidden border bg-[#1e1e2e]">
          <div className="flex items-center justify-between px-4 py-2 bg-[#252539] border-b border-slate-800">
            <span className="text-xs font-mono text-slate-400">Request Body (JSON)</span>
            <button onClick={copyPayload} className="text-slate-400 hover:text-white transition-colors">
              {copiedPayload ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto">
            <code>{JSON.stringify(samplePayload, null, 2)}</code>
          </pre>
        </div>
      </div>
    </div>
  )
}

const samplePayload = {
  id: 'evt_1Z2x3C4v5B6n7M8',
  object: 'event',
  api_version: '2024-01-15',
  created: 1698156131,
  data: {
    object: {
      id: 'sub_9k8j7h6g5f4d3s2',
      amount: 4200,
      currency: 'usd',
      status: 'active',
      customer: 'cus_A1B2C3D4E5',
    },
  },
  type: 'subscription.updated',
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
