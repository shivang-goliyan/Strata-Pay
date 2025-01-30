'use client'

import { useEffect, useState, useCallback } from 'react'
import { Loader2, ArrowRight, Download, ChevronLeft, ChevronRight, CreditCard } from 'lucide-react'
import {
  fetchCurrentSubscription, fetchPlans, fetchInvoices,
  previewPlanChange, changePlan, ApiError,
} from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  ACTIVE: 'default',
  TRIALING: 'secondary',
  PAST_DUE: 'destructive',
  CANCELED: 'destructive',
}

const invoiceStatusVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  PAID: 'default',
  OPEN: 'secondary',
  DRAFT: 'outline',
  VOID: 'destructive',
  UNCOLLECTIBLE: 'destructive',
}

const INVOICES_PER_PAGE = 10

export default function BillingPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'TENANT_ADMIN'

  const [sub, setSub] = useState<any>(null)
  const [plans, setPlans] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [invoicePage, setInvoicePage] = useState(1)

  // plan change dialog
  const [dialogOpen, setDialogOpen] = useState(false)
  const [step, setStep] = useState<'select' | 'preview'>('select')
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)
  const [preview, setPreview] = useState<any>(null)
  const [previewing, setPreviewing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [changeError, setChangeError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p, inv] = await Promise.all([
        fetchCurrentSubscription(),
        fetchPlans(),
        fetchInvoices(),
      ])
      setSub(s)
      setPlans(p)
      setInvoices(inv)
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function openChangePlan() {
    setStep('select')
    setSelectedPlanId(null)
    setPreview(null)
    setChangeError('')
    setDialogOpen(true)
  }

  async function handleSelectPlan(planId: string) {
    setSelectedPlanId(planId)
    setPreviewing(true)
    setChangeError('')
    try {
      const p = await previewPlanChange(planId)
      setPreview(p)
      setStep('preview')
    } catch (err) {
      setChangeError(err instanceof ApiError ? err.message : 'Failed to load preview')
    } finally {
      setPreviewing(false)
    }
  }

  async function handleConfirm() {
    if (!selectedPlanId) return
    setConfirming(true)
    setChangeError('')
    try {
      await changePlan(selectedPlanId)
      setDialogOpen(false)
      toast('Plan updated successfully', 'success')
      load()
    } catch (err) {
      setChangeError(err instanceof ApiError ? err.message : 'Plan change failed')
    } finally {
      setConfirming(false)
    }
  }

  // client-side invoice pagination
  const totalInvoicePages = Math.ceil(invoices.length / INVOICES_PER_PAGE)
  const pagedInvoices = invoices.slice(
    (invoicePage - 1) * INVOICES_PER_PAGE,
    invoicePage * INVOICES_PER_PAGE,
  )

  if (loading) {
    return (
      <div className="space-y-6">
        <div><Skeleton className="h-7 w-24" /><Skeleton className="h-4 w-44 mt-2" /></div>
        <Card>
          <CardHeader className="pb-2"><Skeleton className="h-4 w-40" /></CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-52" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><Skeleton className="h-4 w-20" /></CardHeader>
          <CardContent className="p-0">
            <Table><TableBody>
              {[...Array(4)].map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-8 ml-auto" /></TableCell>
                </TableRow>
              ))}
            </TableBody></Table>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Billing</h2>
        <p className="text-muted-foreground">Subscription and invoices</p>
      </div>

      {/* Current plan */}
      {sub && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-base font-medium">Current Subscription</CardTitle>
            <Badge variant={statusVariant[sub.status] || 'outline'}>{sub.status}</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold">{sub.plan.name}</span>
              <span className="text-muted-foreground">
                ${sub.plan.priceMonthly.toFixed(2)}/{sub.plan.interval === 'ANNUAL' ? 'yr' : 'mo'}
              </span>
            </div>
            <div className="text-sm text-muted-foreground space-y-1">
              <p>Period: {fmtDate(sub.currentPeriodStart)} — {fmtDate(sub.currentPeriodEnd)}</p>
              {sub.cancelAtPeriodEnd && (
                <p className="text-destructive">Cancels at end of period</p>
              )}
            </div>
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={openChangePlan}>
                Change Plan
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Invoices */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-medium">Invoices</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Invoice</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedInvoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4}>
                    <div className="flex flex-col items-center py-12 text-center">
                      <CreditCard className="h-10 w-10 text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">No invoices yet</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                pagedInvoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="text-sm">{fmtDate(inv.createdAt)}</TableCell>
                    <TableCell className="font-mono">${inv.amount.toFixed(2)}</TableCell>
                    <TableCell>
                      <Badge variant={invoiceStatusVariant[inv.status] || 'outline'}>
                        {inv.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {inv.invoiceUrl && (
                        <a href={inv.invoiceUrl} target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="sm">
                            <Download className="h-4 w-4" />
                          </Button>
                        </a>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {totalInvoicePages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-sm text-muted-foreground">
                {invoices.length} invoice{invoices.length !== 1 ? 's' : ''}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={invoicePage <= 1} onClick={() => setInvoicePage(p => p - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm">{invoicePage} / {totalInvoicePages}</span>
                <Button variant="outline" size="sm" disabled={invoicePage >= totalInvoicePages} onClick={() => setInvoicePage(p => p + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Plan change dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{step === 'select' ? 'Choose a Plan' : 'Confirm Plan Change'}</DialogTitle>
            <DialogDescription>
              {step === 'select'
                ? 'Select the plan you want to switch to'
                : 'Review the proration details below'}
            </DialogDescription>
          </DialogHeader>

          {step === 'select' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((plan) => {
                const isCurrent = sub && plan.id === sub.planId
                return (
                  <button
                    key={plan.id}
                    disabled={isCurrent || previewing}
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`rounded-lg border p-4 text-left transition-colors ${
                      isCurrent
                        ? 'border-primary bg-primary/5 cursor-default'
                        : 'hover:border-primary/60 cursor-pointer'
                    } ${previewing && selectedPlanId === plan.id ? 'opacity-70' : ''}`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold">{plan.name}</span>
                      {isCurrent && <Badge variant="outline" className="text-xs">Current</Badge>}
                    </div>
                    <p className="text-xl font-bold">
                      ${plan.priceMonthly.toFixed(2)}
                      <span className="text-sm font-normal text-muted-foreground">
                        /{plan.interval === 'ANNUAL' ? 'yr' : 'mo'}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Up to {plan.maxUsers} users, {plan.maxApiKeys} API keys
                    </p>
                    {previewing && selectedPlanId === plan.id && (
                      <Loader2 className="mt-2 h-4 w-4 animate-spin" />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-3 text-sm">
                <span className="font-medium">{preview.fromPlan.name}</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{preview.toPlan.name}</span>
              </div>
              <div className="rounded-md border p-4 space-y-2 text-sm">
                <Row label="Credit (unused time)" value={`-$${preview.creditAmount.toFixed(2)}`} />
                <Row label="Charge (new plan)" value={`$${preview.chargeAmount.toFixed(2)}`} />
                <div className="border-t pt-2 mt-2">
                  <Row
                    label="Net amount"
                    value={`${preview.netAmount >= 0 ? '' : '-'}$${Math.abs(preview.netAmount).toFixed(2)}`}
                    bold
                  />
                </div>
              </div>
            </div>
          )}

          {changeError && <p className="text-sm text-destructive">{changeError}</p>}

          <DialogFooter>
            {step === 'preview' && (
              <>
                <Button variant="outline" onClick={() => setStep('select')} disabled={confirming}>
                  Back
                </Button>
                <Button onClick={handleConfirm} disabled={confirming}>
                  {confirming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Confirm Change
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={bold ? 'font-medium' : 'text-muted-foreground'}>{label}</span>
      <span className={bold ? 'font-semibold' : 'font-mono'}>{value}</span>
    </div>
  )
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
