import { useState, type FormEvent } from 'react'
import { CalendarPlus, ExternalLink, Pencil } from 'lucide-react'
import { Alert, Badge, Field, Modal, PageHeader, StatCard, Table, type Column } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/hooks'
import { date } from '../../lib/format'
import type { PlatformBilling as PlatformBillingData, PlatformSubscription, SubscriptionStatus } from '../../types'

export const usd = (value: string | number | null | undefined) =>
  `USD ${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const SUBSCRIPTION: Record<SubscriptionStatus, [string, 'green' | 'amber' | 'red' | 'slate']> = {
  active: ['Paid up', 'green'], due: ['Due', 'amber'], overdue: ['Overdue', 'amber'], closed: ['Closed for payment', 'red'], exempt: ['Exempt', 'slate'],
}

/** Give a church months of its subscription free: its unpaid months first, then the months ahead. */
export function ExtendSubscription({ sub, onClose, onDone }: {
  sub: PlatformSubscription; onClose: () => void; onDone: (paidUntil: string, months: number) => void
}) {
  const [months, setMonths] = useState(1)
  const [waiveSetup, setWaiveSetup] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const extend = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.post<{ paid_until: string; months: number }>(`/platform/billing/${sub.id}/extend/`, { months, waive_setup: waiveSetup })
      onDone(res.paid_until, res.months)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }
  const owes = Number(sub.owed_usd) > 0
  return (
    <Modal open onClose={onClose} title={`Extend ${sub.name}'s subscription`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" form="extend-form" disabled={busy}>{busy ? 'Extending…' : `Give ${months} ${months === 1 ? 'month' : 'months'} free`}</button></>}>
      <Alert>{error}</Alert>
      <form id="extend-form" onSubmit={extend} className="grid gap-4">
        <p className="text-[15px] text-mk-slate">
          {sub.paid_until ? <>Paid up to <span className="font-medium">{date(sub.paid_until)}</span>.</> : 'No months paid yet.'}
          {owes && <> It owes {usd(sub.owed_usd)}.</>}
          {' '}Free months cover its unpaid months first, then the months ahead. Nobody is charged for them.
        </p>
        <Field label="Months to give free">
          <select className="input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[1, 2, 3, 6, 12, 24].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'month' : 'months'}</option>)}
          </select>
        </Field>
        {owes && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-[var(--color-primary)]" checked={waiveSetup} onChange={(e) => setWaiveSetup(e.target.checked)} />
            Also waive the setup fee, if it's unpaid
          </label>
        )}
      </form>
    </Modal>
  )
}

/** Exempt a church from paying, or move the day its months start. */
function EditSubscription({ sub, onClose, onSaved }: { sub: PlatformSubscription; onClose: () => void; onSaved: () => void }) {
  const [exempt, setExempt] = useState(sub.exempt)
  const [startedOn, setStartedOn] = useState(sub.started_on)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.patch(`/platform/billing/${sub.id}/`, { exempt, started_on: startedOn })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title={`${sub.name}'s subscription`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" form="subscription-form" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <Alert>{error}</Alert>
      <form id="subscription-form" onSubmit={save} className="grid gap-4">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[var(--color-primary)]" checked={exempt} onChange={(e) => setExempt(e.target.checked)} />
          <span><span className="font-medium text-slate-900">Exempt</span><span className="block text-xs text-slate-500">Pays nothing (e.g. a pilot church). Anything it owes now is cancelled, and its office is never closed.</span></span>
        </label>
        <Field label="Billing day" hint="Its months start on this day of the month. Unpaid months are reissued from the new day; paid months stay paid.">
          <input className="input" type="date" required value={startedOn} onChange={(e) => setStartedOn(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

/** Platform admins: every church's mKanisa subscription, what it owes, and giving months free. */
export default function PlatformBilling() {
  const { data, loading, error, reload } = useApi<PlatformBillingData>('/platform/billing/')
  const [filter, setFilter] = useState<SubscriptionStatus | ''>('')
  const [extending, setExtending] = useState<PlatformSubscription | null>(null)
  const [editing, setEditing] = useState<PlatformSubscription | null>(null)
  const [notice, setNotice] = useState('')
  const rows = data?.results.filter((r) => !filter || r.status === filter)

  const columns: Column<PlatformSubscription>[] = [
    { key: 'name', label: 'Church', render: (s) => (
      <span className="flex flex-col">
        <span className="font-medium text-slate-900">{s.name}</span>
        <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{s.slug}<ExternalLink className="h-3 w-3" /></a>
      </span>
    ) },
    { key: 'status', label: 'Standing', render: (s) => {
      const [label, tone] = SUBSCRIPTION[s.status]
      return (
        <span className="flex flex-col items-start gap-0.5">
          <Badge tone={tone}>{label}</Badge>
          {s.status === 'overdue' && s.closes_on && <span className="text-xs text-slate-500">closes {date(s.closes_on)}</span>}
        </span>
      )
    } },
    { key: 'owed_usd', label: 'Owes', className: 'text-right', render: (s) => (Number(s.owed_usd) > 0 ? usd(s.owed_usd) : '—') },
    { key: 'paid_until', label: 'Paid up to', render: (s) => (s.exempt ? '—' : s.paid_until ? date(s.paid_until) : 'Not yet') },
    { key: 'started_on', label: 'Since', render: (s) => date(s.started_on) },
    { key: 'card', label: 'Card', render: (s) => (s.card ? <span className="text-xs">{s.card}{s.autopay ? ' · auto' : ''}</span> : <span className="text-xs text-slate-500">—</span>) },
    { key: 'last_paid', label: 'Last paid', render: (s) => (s.last_paid ? <span className="text-xs">{date(s.last_paid)} · {usd(s.last_paid_usd)}</span> : <span className="text-xs text-slate-500">Never</span>) },
    { key: 'id', label: '', render: (s) => (
      <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        {!s.exempt && (
          <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setExtending(s)} title="Extend subscription" aria-label={`Extend ${s.name}'s subscription`}><CalendarPlus className="h-4 w-4" /></button>
        )}
        <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditing(s)} title="Exempt or billing day" aria-label={`Edit ${s.name}'s subscription`}><Pencil className="h-4 w-4" /></button>
      </span>
    ) },
  ]

  const counts = data?.counts
  const chips: [SubscriptionStatus | '', string][] = [
    ['', `All${data ? ` (${data.results.length})` : ''}`],
    ...(Object.keys(SUBSCRIPTION) as SubscriptionStatus[]).map((s) => [s, `${SUBSCRIPTION[s][0]}${counts ? ` (${counts[s]})` : ''}`] as [SubscriptionStatus, string]),
  ]

  return (
    <>
      <PageHeader title="Billing" subtitle="What each church pays mKanisa: who's paid up, who owes, and giving months free." />
      <Alert tone="green">{notice}</Alert>
      <Alert>{error?.message}</Alert>
      {data && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Monthly fee" value={usd(data.prices.monthly_usd)} hint={Number(data.prices.setup_usd) > 0 ? `Setup ${usd(data.prices.setup_usd)} · ${data.prices.grace_days} days' grace` : `${data.prices.grace_days} days' grace`} />
          <StatCard label="Owed" value={usd(data.owed_usd)} hint={`${data.counts.due + data.counts.overdue + data.counts.closed} churches owe`} />
          <StatCard label="Closed for payment" value={String(data.counts.closed)} hint={`${data.counts.overdue} overdue`} />
          <StatCard label="Collected" value={usd(data.collected_usd)} hint="All time" />
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter by standing">
        {chips.map(([key, label]) => (
          <button key={key || 'all'} role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
            className={`rounded-full border px-3 py-1 text-sm ${filter === key ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>
      <Table columns={columns} rows={rows} loading={loading} onRowClick={setEditing} empty="No churches here." />
      {extending && <ExtendSubscription sub={extending} onClose={() => setExtending(null)} onDone={(paidUntil, months) => {
        setNotice(`${extending.name} has ${months} free ${months === 1 ? 'month' : 'months'}: paid up to ${date(paidUntil)}.`)
        setExtending(null)
        reload()
      }} />}
      {editing && <EditSubscription sub={editing} onClose={() => setEditing(null)} onSaved={() => {
        setNotice(`${editing.name}'s subscription saved.`)
        setEditing(null)
        reload()
      }} />}
    </>
  )
}
