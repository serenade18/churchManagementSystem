import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarClock, CreditCard, Receipt, Smartphone, Trash2, Wallet } from 'lucide-react'
import { Alert, Badge, Field, PageHeader, Spinner, StatCard, Table, type Column } from '../../components/ui'
import { api, errorMessage, request } from '../../lib/api'
import { useCan } from '../../lib/access'
import { useAuth } from '../../lib/auth'
import { useApi } from '../../lib/hooks'
import { currencyMoney, date, dateTime } from '../../lib/format'
import type { BillingInvoice, BillingPayment, BillingSummary, SubscriptionStatus } from '../../types'

type Tone = 'green' | 'amber' | 'red' | 'slate' | 'blue'

const usd = (value: string | number | null | undefined) => `USD ${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const STANDING: Record<SubscriptionStatus, [string, Tone]> = {
  active: ['Paid up', 'green'], due: ['Due', 'amber'], overdue: ['Overdue', 'amber'], closed: ['Office closed', 'red'], exempt: ['No charge', 'slate'],
}
const INVOICE_STATUS: Record<BillingInvoice['status'], [string, Tone]> = {
  open: ['Unpaid', 'amber'], paid: ['Paid', 'green'], free: ['Free from mKanisa', 'blue'], void: ['Cancelled', 'slate'],
}
const PAYMENT_STATUS: Record<BillingPayment['status'], [string, Tone]> = {
  pending: ['Waiting', 'amber'], paid: ['Paid', 'green'], failed: ['Failed', 'red'],
}

const period = (i: BillingInvoice) => (i.kind === 'monthly' && i.period_end ? `${date(i.period_start)} – ${date(i.period_end)}` : date(i.period_start))

/** What the standing means, in a sentence. */
function standingText(b: BillingSummary) {
  switch (b.status) {
    case 'exempt': return 'mKanisa doesn\'t charge your church.'
    case 'active': return b.paid_until ? `Paid up to ${date(b.paid_until)}. The next month is due on ${date(b.next_due)}.` : `Nothing is owed. The next month is due on ${date(b.next_due)}.`
    case 'due': return `${usd(b.owed_usd)} is due today.`
    case 'overdue': return `${usd(b.owed_usd)} is overdue. Pay by ${date(b.closes_on)} to keep the church office open.`
    case 'closed': return `The church office is closed until ${usd(b.owed_usd)} is paid. Your public page and giving still work.`
  }
}

/** The church's mKanisa subscription: what it costs, what is owed, paying it, and its history. */
export default function Billing() {
  const can = useCan()
  const canPay = can('billing', true)
  const auth = useAuth()
  const { data: billing, error, loading, reload, setData } = useApi<BillingSummary>('/cms/billing/')
  const invoices = useApi<BillingInvoice[]>('/cms/billing/invoices/')
  const payments = useApi<BillingPayment[]>('/cms/billing/payments/')
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState<'' | 'card' | 'saved_card' | 'mpesa' | 'autopay' | 'forget'>('')
  const [phone, setPhone] = useState(auth.user?.phone_number || '')
  const [waiting, setWaiting] = useState<BillingPayment | null>(null)
  const [params, setParams] = useSearchParams()
  const confirmed = useRef(false)

  const refresh = () => {
    reload()
    invoices.reload()
    payments.reload()
    auth.reload() // the banner, and the office opening again
  }

  // Back from Stripe Checkout: ?paid=<reference> (check it with Stripe) or ?cancelled=1.
  useEffect(() => {
    const reference = params.get('paid')
    if (params.get('cancelled')) {
      setNotice('The card payment was cancelled. Nothing was charged.')
      setParams({}, { replace: true })
    }
    if (!reference || confirmed.current) return
    confirmed.current = true
    setParams({}, { replace: true })
    api.post<BillingPayment>('/cms/billing/confirm/', { reference })
      .then((p) => {
        if (p.status === 'paid') setNotice(`Thank you: ${usd(p.amount_usd)} paid by card${p.receipt ? ` (${p.receipt})` : ''}. Your card is saved for later months.`)
        else if (p.status === 'failed') setFailed(p.detail || 'The card payment didn\'t go through.')
        else setNotice('Your card payment is being confirmed. This page updates when it does.')
        refresh()
      })
      .catch((err) => setFailed(errorMessage(err)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, setParams])

  // An M-PESA prompt: check on it every few seconds for up to two minutes.
  useEffect(() => {
    if (!waiting || waiting.status !== 'pending') return
    let tries = 0
    const timer = setInterval(async () => {
      tries += 1
      try {
        const p = await api.get<BillingPayment>(`/cms/billing/payments/${waiting.id}/`)
        if (p.status !== 'pending') {
          clearInterval(timer)
          setWaiting(null)
          if (p.status === 'paid') setNotice(`Thank you: ${currencyMoney(p.amount, p.currency)} paid by M-PESA${p.receipt ? ` (${p.receipt})` : ''}.`)
          else setFailed(p.detail || 'The M-PESA payment wasn\'t completed.')
          refresh()
        }
      } catch { /* try again next tick */ }
      if (tries >= 40) {
        clearInterval(timer)
        setWaiting(null)
        setNotice('We haven\'t heard back from M-PESA yet. If you paid, it shows here once it\'s confirmed.')
        refresh()
      }
    }, 3000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting])

  const pay = async (method: 'card' | 'saved_card' | 'mpesa', e?: FormEvent) => {
    e?.preventDefault()
    setBusy(method)
    setFailed('')
    setNotice('')
    try {
      const res = await api.post<BillingPayment & { url?: string }>('/cms/billing/pay/', method === 'mpesa' ? { method, phone_number: phone } : { method })
      if (res.url) {
        window.location.href = res.url // Stripe Checkout; it comes back to /billing?paid=…
        return
      }
      if (method === 'mpesa') {
        setWaiting(res)
        setNotice(`An M-PESA prompt for ${currencyMoney(res.amount, res.currency)} was sent to ${phone}. Enter your PIN on the phone to pay.`)
      } else if (res.status === 'paid') {
        setNotice(`Thank you: ${usd(res.amount_usd)} charged to ${res.receipt || 'your saved card'}.`)
        refresh()
      } else if (res.status === 'failed') {
        setFailed(res.detail || 'The saved card was declined.')
        refresh()
      } else {
        setNotice('The card payment is being processed. This page updates when it\'s done.')
        refresh()
      }
    } catch (err) {
      setFailed(errorMessage(err))
    }
    setBusy('')
  }

  const setAutopay = async (autopay: boolean) => {
    setBusy('autopay')
    setFailed('')
    try {
      setData(await request<BillingSummary>('/cms/billing/card/', { method: 'PATCH', body: { autopay } }))
    } catch (err) {
      setFailed(errorMessage(err))
    }
    setBusy('')
  }

  const forgetCard = async () => {
    if (!window.confirm('Remove the saved card? Later months won\'t be charged to it.')) return
    setBusy('forget')
    setFailed('')
    try {
      setData(await request<BillingSummary>('/cms/billing/card/', { method: 'DELETE' }))
      setNotice('The saved card was removed.')
    } catch (err) {
      setFailed(errorMessage(err))
    }
    setBusy('')
  }

  if (loading && !billing) return <Spinner className="mx-auto mt-20 h-8 w-8" />
  if (!billing) return <><PageHeader title="Billing" /><Alert>{error?.message || 'Billing couldn\'t be loaded.'}</Alert></>

  const [label, tone] = STANDING[billing.status]
  const owes = Number(billing.owed_usd) > 0
  const sub = billing.subscription
  const local = Object.entries(billing.prices.local)

  const invoiceColumns: Column<BillingInvoice>[] = [
    { key: 'kind_label', label: 'For' },
    { key: 'period_start', label: 'Period', render: period },
    { key: 'due_on', label: 'Due', render: (i) => date(i.due_on) },
    { key: 'amount_usd', label: 'Amount', className: 'text-right', render: (i) => usd(i.amount_usd) },
    { key: 'status', label: 'Status', render: (i) => { const [l, t] = INVOICE_STATUS[i.status]; return <Badge tone={t}>{l}</Badge> } },
    { key: 'paid_at', label: 'Paid', render: (i) => (i.paid_at ? date(i.paid_at) : '—') },
  ]
  const paymentColumns: Column<BillingPayment>[] = [
    { key: 'created_at', label: 'When', render: (p) => dateTime(p.paid_at || p.created_at) },
    { key: 'method', label: 'Method', render: (p) => (p.method === 'mpesa' ? 'M-PESA' : p.automatic ? 'Saved card (automatic)' : 'Card') },
    { key: 'amount', label: 'Amount', className: 'text-right', render: (p) => (
      <span className="flex flex-col items-end">
        {currencyMoney(p.amount, p.currency)}
        {p.currency !== 'USD' && <span className="text-xs text-slate-500">{usd(p.amount_usd)}</span>}
      </span>
    ) },
    { key: 'receipt', label: 'Receipt', render: (p) => <span className="font-mono text-xs">{p.receipt || '—'}</span> },
    { key: 'by', label: 'By', render: (p) => p.by || (p.automatic ? 'Automatic' : '—') },
    { key: 'status', label: 'Status', render: (p) => {
      const [l, t] = PAYMENT_STATUS[p.status]
      return <span className="flex flex-col items-start gap-0.5"><Badge tone={t}>{l}</Badge>{p.status === 'failed' && p.detail && <span className="text-xs text-slate-500">{p.detail}</span>}</span>
    } },
  ]

  return (
    <>
      <PageHeader title="Billing" subtitle="Your church's mKanisa subscription: what it costs, what's owed, and paying it." />
      <Alert tone="green">{notice}</Alert>
      <Alert>{failed}</Alert>

      <section className={`mb-6 rounded-[20px] border px-6 py-5 ${billing.status === 'closed' ? 'border-[#F0C7BF] bg-[#FBEDEA]' : billing.status === 'overdue' || billing.status === 'due' ? 'border-[#EADCB8] bg-[#FBF4E4]' : 'border-mk-border bg-white'}`}>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={tone}>{label}</Badge>
          {owes && <span className="font-display text-2xl font-semibold text-mk-forest">{usd(billing.owed_usd)}</span>}
          {owes && billing.owed_kes && <span className="text-sm text-mk-muted">≈ {currencyMoney(billing.owed_kes, 'KES')} by M-PESA</span>}
        </div>
        <p className="mt-2 text-[15px] text-mk-slate">{standingText(billing)}</p>
      </section>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Monthly fee" value={usd(billing.prices.monthly_usd)} icon={Receipt}
          hint={local.length ? local.map(([code, p]) => currencyMoney(p.monthly, code)).join(' · ') : undefined} />
        <StatCard label="Paid up to" value={billing.paid_until ? date(billing.paid_until) : '—'} icon={CalendarClock} hint={`Next month due ${date(billing.next_due)}`} />
        <StatCard label="Subscribed since" value={date(sub.started_on)} icon={Wallet}
          hint={Number(billing.prices.setup_usd) > 0 ? `Setup fee ${usd(billing.prices.setup_usd)}, once` : undefined} />
        <StatCard label="Saved card" value={sub.card || 'None'} icon={CreditCard} hint={sub.card ? (sub.autopay ? 'Charged automatically each month' : 'Automatic payments off') : 'Pay by card once to save one'} />
      </div>

      {owes && !sub.exempt && (
        <section className="card mb-6 p-6">
          <h2 className="font-display text-xl font-semibold text-mk-forest">Pay {usd(billing.owed_usd)}</h2>
          <p className="mt-1 text-sm text-mk-muted">
            {billing.open.map((i) => `${i.kind_label}${i.kind === 'monthly' ? ` (${date(i.period_start)})` : ''}`).join(', ')}.
          </p>
          {!canPay ? (
            <p className="mt-4 text-sm text-slate-600">Ask the church owner or treasurer to pay.</p>
          ) : (
            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              <div className="flex flex-col gap-3">
                <h3 className="flex items-center gap-2 font-semibold text-slate-900"><CreditCard className="h-4 w-4" /> Card</h3>
                {!billing.methods.card ? (
                  <p className="text-sm text-slate-500">Card payments aren't available yet.</p>
                ) : (
                  <>
                    {sub.card && (
                      <button className="btn-primary self-start" disabled={Boolean(busy) || Boolean(waiting)} onClick={() => pay('saved_card')}>
                        {busy === 'saved_card' ? 'Charging…' : `Pay ${usd(billing.owed_usd)} with ${sub.card}`}
                      </button>
                    )}
                    <button className={`${sub.card ? 'btn-secondary' : 'btn-primary'} self-start`} disabled={Boolean(busy) || Boolean(waiting)} onClick={() => pay('card')}>
                      {busy === 'card' ? 'Opening Stripe…' : sub.card ? 'Pay with another card' : `Pay ${usd(billing.owed_usd)} by card`}
                    </button>
                    <p className="text-xs text-slate-500">Paid in USD through Stripe. The card is saved and charged automatically for later months; you can turn that off below.</p>
                  </>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Smartphone className="h-4 w-4" /> M-PESA</h3>
                {!billing.methods.mpesa ? (
                  <p className="text-sm text-slate-500">M-PESA payments aren't available yet.</p>
                ) : (
                  <form onSubmit={(e) => pay('mpesa', e)} className="flex flex-col gap-3">
                    <Field label="M-PESA number">
                      <input className="input" required inputMode="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </Field>
                    <button className="btn-primary self-start" disabled={Boolean(busy) || Boolean(waiting)}>
                      {busy === 'mpesa' ? 'Sending…' : waiting ? 'Waiting for your PIN…' : `Send prompt${billing.owed_kes ? ` for ${currencyMoney(billing.owed_kes, 'KES')}` : ''}`}
                    </button>
                    {waiting && <p className="flex items-center gap-2 text-sm text-slate-600"><Spinner className="h-4 w-4" /> Enter your M-PESA PIN on the phone. This page updates when it's paid.</p>}
                  </form>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {sub.card && canPay && (
        <section className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-mk-forest">Automatic payments</h2>
            <p className="mt-1 text-sm text-mk-muted">Charge {sub.card} each month when the subscription falls due.</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-[var(--color-primary)]" checked={sub.autopay} disabled={busy === 'autopay'} onChange={(e) => setAutopay(e.target.checked)} />
              {sub.autopay ? 'On' : 'Off'}
            </label>
            <button className="btn-secondary px-3 py-1.5 text-sm text-[#8E2F22]" disabled={busy === 'forget'} onClick={forgetCard}><Trash2 className="h-4 w-4" /> Remove card</button>
          </div>
        </section>
      )}

      <h2 className="mb-3 font-display text-xl font-semibold text-mk-forest">Invoices</h2>
      <div className="mb-8"><Table columns={invoiceColumns} rows={invoices.data} loading={invoices.loading} empty="No invoices yet." /></div>
      <h2 className="mb-3 font-display text-xl font-semibold text-mk-forest">Payments</h2>
      <Table columns={paymentColumns} rows={payments.data} loading={payments.loading} empty="No payments yet." />
    </>
  )
}
