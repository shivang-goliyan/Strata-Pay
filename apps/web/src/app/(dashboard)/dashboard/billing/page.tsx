'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Loader2, ArrowRight, Download, ChevronLeft, ChevronRight,
  CreditCard, Check, HelpCircle,
} from 'lucide-react'
import {
  fetchCurrentSubscription, fetchPlans, fetchInvoices,
  previewPlanChange, changePlan, ApiError,
} from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

const INVOICES_PER_PAGE = 10

export default function BillingPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'TENANT_ADMIN'

  const [sub, setSub] = useState<any>(null)
  const [plans, setPlans] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [invoicePage, setInvoicePage] = useState(1)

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

  const totalInvoicePages = Math.ceil(invoices.length / INVOICES_PER_PAGE)
  const pagedInvoices = invoices.slice(
    (invoicePage - 1) * INVOICES_PER_PAGE,
    invoicePage * INVOICES_PER_PAGE,
  )

  if (loading) {
    return (
      <div className="space-y-8">
        <div><Skeleton className="h-8 w-48" /><Skeleton className="h-4 w-72 mt-2" /></div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            <div className="rounded border bg-white p-6 shadow-sm space-y-4">
              <Skeleton className="h-5 w-20" /><Skeleton className="h-6 w-40" />
              <Skeleton className="h-10 w-full" />
            </div>
            <div className="rounded border bg-white shadow-sm">
              <div className="p-6 border-b"><Skeleton className="h-5 w-32" /></div>
              {[...Array(3)].map((_, i) => (
                <div key={i} className="px-6 py-4 flex gap-8">
                  <Skeleton className="h-4 w-28" /><Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-16" /><Skeleton className="h-4 w-12" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            <div className="rounded border bg-white p-6 space-y-4">
              <Skeleton className="h-5 w-28" /><Skeleton className="h-2 w-full" />
              <Skeleton className="h-2 w-full" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Billing Dashboard</h1>
          <p className="text-muted-foreground">Manage your subscription, payment methods, and billing history.</p>
        </div>
        <Button variant="outline" className="gap-2 w-fit">
          <Download className="h-4 w-4" />
          Export History
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 flex flex-col gap-8">
          {/* Subscription card */}
          {sub && (
            <div className="rounded border bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex flex-col gap-1">
                  <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium w-fit ${
                    sub.status === 'ACTIVE'
                      ? 'bg-emerald-50 text-emerald-700'
                      : sub.status === 'PAST_DUE'
                      ? 'bg-red-50 text-red-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {sub.status}
                  </span>
                  <h3 className="mt-2 text-lg font-bold">Current Subscription</h3>
                  <p className="text-sm text-muted-foreground">You are currently on the {sub.plan.name} Plan</p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-black tracking-tight">
                    ${(Number(sub.plan.priceMonthly) / 100).toFixed(2)}
                    <span className="text-lg font-normal text-muted-foreground">
                      /{sub.plan.interval === 'ANNUAL' ? 'yr' : 'mo'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">
                    Billed {sub.plan.interval === 'ANNUAL' ? 'Annually' : 'Monthly'}
                  </p>
                </div>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded border border-slate-100 bg-slate-50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Next Billing Date</p>
                  <p className="mt-1 text-sm font-semibold text-slate-700">{fmtDate(sub.currentPeriodEnd)}</p>
                </div>
                <div className="rounded border border-slate-100 bg-slate-50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Payment Method</p>
                  <div className="mt-1 flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-slate-400" />
                    <p className="text-sm font-semibold text-slate-700">Visa ending in 4242</p>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-6">
                  {sub.cancelAtPeriodEnd ? (
                    <span className="text-sm text-destructive font-medium">Cancels at end of period</span>
                  ) : (
                    <button className="text-sm font-semibold text-slate-600 hover:text-slate-900">
                      Cancel Subscription
                    </button>
                  )}
                  <Button onClick={openChangePlan}>Change Plan</Button>
                </div>
              )}
            </div>
          )}

          {/* Invoices */}
          <div className="rounded border bg-white overflow-hidden shadow-sm">
            <div className="border-b px-6 py-4">
              <h3 className="text-lg font-bold">Recent Invoices</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Invoice ID</th>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-6 py-3">Amount</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center">
                        <CreditCard className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                        <p className="text-sm text-muted-foreground">No invoices yet</p>
                      </td>
                    </tr>
                  ) : (
                    pagedInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="px-6 py-4 font-medium">
                          #{inv.stripeInvoiceId?.slice(-8) || inv.id.slice(0, 8)}
                        </td>
                        <td className="px-6 py-4 text-slate-500">{fmtDate(inv.createdAt)}</td>
                        <td className="px-6 py-4">${(Number(inv.amount) / 100).toFixed(2)}</td>
                        <td className="px-6 py-4">
                          <InvoiceStatus status={inv.status} />
                        </td>
                        <td className="px-6 py-4 text-right">
                          {inv.invoiceUrl ? (
                            <a
                              href={inv.invoiceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline font-medium text-sm"
                            >
                              Download
                            </a>
                          ) : inv.status === 'OPEN' ? (
                            <span className="text-primary font-medium text-sm">Pay Now</span>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalInvoicePages > 1 && (
              <div className="flex items-center justify-between border-t px-6 py-3">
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
          </div>
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6">
          <div className="rounded border bg-white p-6">
            <h4 className="font-bold">Usage Limits</h4>
            <p className="mt-1 text-sm text-muted-foreground">Track your current cycle usage.</p>
            <div className="mt-6 space-y-4">
              <UsageBar label="Transactions" used={1240} total={5000} />
              <UsageBar label="Team Seats" used={4} total={sub?.plan?.maxUsers || 10} />
            </div>
          </div>
          <div className="rounded border border-primary/10 bg-primary/5 p-6">
            <HelpCircle className="h-5 w-5 text-primary mb-2" />
            <h4 className="font-bold">Need help?</h4>
            <p className="mt-2 text-sm text-slate-600">
              Check our documentation or contact our support team for billing inquiries.
            </p>
            <a className="mt-4 inline-block text-sm font-bold text-primary hover:underline" href="#">
              Contact Support →
            </a>
          </div>
        </div>
      </div>

      {/* Plan change dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">
              {step === 'select' ? 'Choose a plan' : 'Confirm Plan Change'}
            </DialogTitle>
            <DialogDescription>
              {step === 'select'
                ? 'Pick the perfect plan for your business needs.'
                : 'Review the proration details below'}
            </DialogDescription>
          </DialogHeader>

          {step === 'select' && (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {plans.map((plan) => {
                const isCurrent = sub && plan.id === sub.planId
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col rounded border p-6 ${
                      isCurrent
                        ? 'border-primary bg-primary/5'
                        : 'border-slate-200'
                    }`}
                  >
                    <h3 className="text-lg font-bold">{plan.name}</h3>
                    <div className="my-4">
                      <span className="text-3xl font-black">
                        ${(Number(plan.priceMonthly) / 100).toFixed(0)}
                      </span>
                      <span className="text-muted-foreground">
                        /{plan.interval === 'ANNUAL' ? 'yr' : 'mo'}
                      </span>
                    </div>
                    <ul className="mb-6 flex-1 space-y-2.5 text-sm text-slate-600">
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-primary" />
                        Up to {plan.maxUsers} users
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-primary" />
                        {plan.maxApiKeys} API keys
                      </li>
                    </ul>
                    <Button
                      variant={isCurrent ? 'outline' : 'default'}
                      className="w-full"
                      disabled={isCurrent || previewing}
                      onClick={() => handleSelectPlan(plan.id)}
                    >
                      {previewing && selectedPlanId === plan.id ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : null}
                      {isCurrent ? 'Current Plan' : 'Upgrade'}
                    </Button>
                  </div>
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
              <div className="rounded border p-4 space-y-2 text-sm">
                <ProrationRow label="Credit (unused time)" value={`-$${preview.creditAmount.toFixed(2)}`} />
                <ProrationRow label="Charge (new plan)" value={`$${preview.chargeAmount.toFixed(2)}`} />
                <div className="border-t pt-2 mt-2">
                  <ProrationRow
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

function InvoiceStatus({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PAID: 'bg-green-100 text-green-700',
    OPEN: 'bg-slate-100 text-slate-600',
    DRAFT: 'bg-slate-100 text-slate-500',
    VOID: 'bg-red-100 text-red-700',
    UNCOLLECTIBLE: 'bg-red-100 text-red-700',
  }
  return (
    <span className={`inline-flex items-center rounded px-2 py-1 text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-600'}`}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  )
}

function UsageBar({ label, used, total }: { label: string; used: number; total: number }) {
  const pct = Math.min((used / total) * 100, 100)
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-bold">{used.toLocaleString()} / {total.toLocaleString()}</span>
      </div>
      <div className="h-2 w-full rounded bg-slate-100">
        <div className="h-full rounded bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function ProrationRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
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
