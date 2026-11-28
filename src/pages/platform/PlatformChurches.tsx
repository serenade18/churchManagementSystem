import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarPlus, ExternalLink, KeyRound, LogIn, Pencil, Plus, Trash2, UserPlus } from 'lucide-react'
import { Alert, Badge, Field, Modal, PageHeader, Table, type Column } from '../../components/ui'
import { api, errorMessage, request } from '../../lib/api'
import { useApi } from '../../lib/hooks'
import { date } from '../../lib/format'
import { useForm } from '../../lib/useForm'
import type { Page, PlatformChurch, PlatformSubscription } from '../../types'
import { ExtendSubscription, SUBSCRIPTION } from './PlatformBilling'

const host = () => window.location.hostname.replace(/^www\./, '')

function ChurchForm({ church, onClose, onSaved }: { church: PlatformChurch | null; onClose: () => void; onSaved: (c: PlatformChurch) => void }) {
  const { values, set, errors, error, busy, submit } = useForm({
    name: church?.name || '', slug: church?.slug || '', custom_domain: church?.custom_domain || '',
    is_active: church?.is_active ?? true, is_listed: church?.is_listed ?? true,
    mpesa_shortcode: church?.mpesa_shortcode || '', mpesa_shortcode_type: church?.mpesa_shortcode_type || 'Paybill',
    mpesa_passkey: '', mpesa_consumer_key: '', mpesa_consumer_secret: '', sasapay_merchant_code: church?.sasapay_merchant_code || '',
  })
  const moving = Boolean(church && values.slug && values.slug !== church.slug)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const body = { ...values, custom_domain: values.custom_domain.trim() || null }
    const saved = await submit(() => (church
      ? api.patch<PlatformChurch>(`/platform/churches/${church.id}/`, body)
      : api.post<PlatformChurch>('/platform/churches/', body))).catch(() => null)
    if (saved) onSaved(saved)
  }
  const secret = church?.has_own_mpesa ? 'Saved. Leave empty to keep it.' : undefined
  return (
    <Modal open wide onClose={onClose} title={church ? `Edit ${church.name}` : 'Add a church'}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" form="church-form" disabled={busy}>{busy ? 'Saving…' : church ? 'Save' : 'Add church'}</button></>}>
      <Alert>{error}</Alert>
      <form id="church-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Church name *" error={errors.name}><input className="input" required value={values.name} onChange={set('name')} /></Field>
        <Field label="Address *" error={errors.slug} hint={moving ? undefined : 'Lowercase letters, digits and hyphens.'}>
          <div className="flex items-center">
            <input className="input rounded-r-none font-mono" required value={values.slug}
              onChange={(e) => set('slug')(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="pceasukari" />
            <span className="rounded-r-lg border border-l-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500">.{host()}</span>
          </div>
          {moving && !errors.slug && (
            <span role="status" className="mt-1.5 block rounded-lg bg-[#FBF4E4] px-3 py-2 text-[13px] text-[#8A5A00]">
              Moves the whole site to {values.slug}.{host()}. {church?.slug}.{host()} stops working straight away: nothing forwards from it,
              so update printed QR codes and shared links, and staff sign in again at the new address.
            </span>
          )}
        </Field>
        <Field label="Own domain (optional)" error={errors.custom_domain} hint="e.g. pceasukari.org: point its DNS at this server first." className="sm:col-span-2">
          <input className="input font-mono" value={values.custom_domain} onChange={set('custom_domain')} placeholder="pceasukari.org" />
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--color-primary)]" checked={values.is_active} onChange={set('is_active')} /> Open (its site and admin work)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--color-primary)]" checked={values.is_listed} onChange={set('is_listed')} /> Listed in the church directory</label>

        <h3 className="mt-2 font-semibold text-slate-900 sm:col-span-2">M-PESA (Daraja)</h3>
        <p className="-mt-3 text-xs text-slate-500 sm:col-span-2">The church's own Paybill. Leave empty to use the platform's.</p>
        <Field label="Paybill / till number" error={errors.mpesa_shortcode}><input className="input font-mono" value={values.mpesa_shortcode} onChange={set('mpesa_shortcode')} /></Field>
        <Field label="Type" error={errors.mpesa_shortcode_type}>
          <select className="input" value={values.mpesa_shortcode_type} onChange={set('mpesa_shortcode_type')}><option>Paybill</option><option>Till</option></select>
        </Field>
        <Field label="Passkey" error={errors.mpesa_passkey} hint={secret}><input className="input font-mono" type="password" autoComplete="off" value={values.mpesa_passkey} onChange={set('mpesa_passkey')} /></Field>
        <Field label="Consumer key" error={errors.mpesa_consumer_key} hint={secret}><input className="input font-mono" type="password" autoComplete="off" value={values.mpesa_consumer_key} onChange={set('mpesa_consumer_key')} /></Field>
        <Field label="Consumer secret" error={errors.mpesa_consumer_secret} hint={secret}><input className="input font-mono" type="password" autoComplete="off" value={values.mpesa_consumer_secret} onChange={set('mpesa_consumer_secret')} /></Field>
        <Field label="SasaPay merchant code" error={errors.sasapay_merchant_code}><input className="input font-mono" value={values.sasapay_merchant_code} onChange={set('sasapay_merchant_code')} /></Field>
      </form>
    </Modal>
  )
}

function FirstAdmin({ church, onClose, onDone }: { church: PlatformChurch; onClose: () => void; onDone: (signIn: string) => void }) {
  const { values, set, errors, error, busy, submit } = useForm({ role: 'owner', first_name: '', last_name: '', username: '', email: '', phone_number: '', password: '' })
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const res = await submit(() => api.post<{ sign_in: string }>(`/platform/churches/${church.id}/admins/`, values)).catch(() => null)
    if (res) onDone(res.sign_in)
  }
  return (
    <Modal open onClose={onClose} title={`Add an admin for ${church.name}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" form="admin-form" disabled={busy}>{busy ? 'Creating…' : 'Create admin'}</button></>}>
      <p className="mb-4 text-sm text-slate-600">They sign in at the church's address. Start with the owner: they add the rest of the staff and choose each person's roles and branches.</p>
      <Alert>{error}</Alert>
      <form id="admin-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2 sm:col-span-2" role="radiogroup" aria-label="Role">
          {([['owner', 'Church owner', 'Everything in the church: staff and roles, branches, giving, members, settings.'],
            ['admin', 'Church admin', 'Runs every branch day to day and the finances, without managing staff.']] as const).map(([key, label, text]) => (
            <label key={key} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 text-sm ${values.role === key ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`}>
              <input type="radio" name="role" className="mt-0.5 accent-[var(--color-primary)]" checked={values.role === key} onChange={() => set('role')(key)} />
              <span><span className="font-medium text-slate-900">{label}</span><span className="block text-xs text-slate-500">{text}</span></span>
            </label>
          ))}
        </div>
        <Field label="First name" error={errors.first_name}><input className="input" required value={values.first_name} onChange={set('first_name')} /></Field>
        <Field label="Last name" error={errors.last_name}><input className="input" required value={values.last_name} onChange={set('last_name')} /></Field>
        <Field label="Username" error={errors.username}><input className="input" required autoComplete="off" value={values.username} onChange={set('username')} /></Field>
        <Field label="Phone" error={errors.phone_number}><input className="input" required inputMode="tel" value={values.phone_number} onChange={set('phone_number')} /></Field>
        <Field label="Email" error={errors.email} className="sm:col-span-2"><input className="input" required type="email" value={values.email} onChange={set('email')} /></Field>
        <Field label="Temporary password" error={errors.password} hint="Share it privately; they can change it in Settings." className="sm:col-span-2">
          <input className="input" required type="text" autoComplete="new-password" value={values.password} onChange={set('password')} />
        </Field>
      </form>
    </Modal>
  )
}

/** Deleting a church for good: they type its address first, so it can't be done by a slip of the mouse. */
function DeleteChurch({ church, onClose, onDeleted }: { church: PlatformChurch; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const matches = typed.trim().toLowerCase() === church.slug
  const remove = async (e: FormEvent) => {
    e.preventDefault()
    if (!matches) return
    setBusy(true)
    setError('')
    try {
      await request(`/platform/churches/${church.id}/`, { method: 'DELETE', params: { confirm: church.slug } })
      onDeleted()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title={`Delete ${church.name}?`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-danger" form="delete-church" disabled={!matches || busy}>{busy ? 'Deleting…' : 'Delete for good'}</button></>}>
      <Alert>{error}</Alert>
      <form id="delete-church" onSubmit={remove} className="grid gap-4">
        <p className="text-[15px] text-mk-slate">
          This removes the church and everything in it straight away: its {church.member_count} {church.member_count === 1 ? 'member' : 'members'},
          giving records, attendance, groups, payroll, messages and branding, and its {church.admin_count} {church.admin_count === 1 ? "admin's account" : "admins' accounts"}.
          {' '}<span className="font-medium">{church.domain || church.slug}</span> stops working. It can't be undone.
        </p>
        {church.is_active && (
          <p className="rounded-lg bg-[#FBF4E4] px-3 py-2 text-[13px] text-[#8A5A00]">
            To keep its records instead, close it: edit the church and untick "Open".
          </p>
        )}
        <Field label={<>Type <span className="font-mono">{church.slug}</span> to confirm</>}>
          <input className="input font-mono" autoFocus autoComplete="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

/** Platform admins: every church on mKanisa. */
export default function PlatformChurches() {
  const { data, loading, error, reload } = useApi<Page<PlatformChurch> | PlatformChurch[]>('/platform/churches/', { page_size: 500 })
  const rows = Array.isArray(data) ? data : data?.results
  // Each church's subscription (billing is off on a single-church install: the column then stays empty).
  const billing = useApi<{ results: PlatformSubscription[] }>('/platform/billing/')
  const subs = new Map((billing.data?.results || []).map((s) => [s.id, s]))
  const [extending, setExtending] = useState<PlatformChurch | null>(null)
  const [editing, setEditing] = useState<PlatformChurch | 'new' | null>(null)
  const [adding, setAdding] = useState<PlatformChurch | null>(null)
  const [deleting, setDeleting] = useState<PlatformChurch | null>(null)
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState('')
  // From the overview: ?new=1 opens "Add a church", ?edit=<id> that church (e.g. to fix its M-PESA keys).
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (params.get('new')) setEditing('new')
    else if (params.get('edit') && rows) {
      const church = rows.find((c) => String(c.id) === params.get('edit'))
      if (church) setEditing(church)
    } else return
    setParams({}, { replace: true })
  }, [params, rows, setParams])

  // The church's office in a new tab, signed in as you (a one-minute, one-use link).
  const openOffice = async (c: PlatformChurch) => {
    setFailed('')
    const tab = window.open('', '_blank') // now, while it still counts as a click; popup blockers refuse it later
    try {
      const { url } = await api.post<{ url: string }>(`/platform/churches/${c.id}/office/`)
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else window.location.href = url
    } catch (err) {
      tab?.close()
      setFailed(`Couldn't open ${c.name}'s office: ${errorMessage(err)}`)
    }
  }

  const columns: Column<PlatformChurch>[] = [
    { key: 'name', label: 'Church', render: (c) => <span className="font-medium text-slate-900">{c.name}</span> },
    { key: 'url', label: 'Address', render: (c) => <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{c.domain || c.slug}<ExternalLink className="h-3 w-3" /></a> },
    { key: 'is_active', label: 'Status', render: (c) => <Badge tone={c.is_active ? 'green' : 'slate'}>{c.is_active ? 'Open' : 'Closed'}</Badge> },
    { key: 'has_own_mpesa', label: 'M-PESA', render: (c) => (c.has_own_mpesa ? <span className="inline-flex items-center gap-1 text-xs"><KeyRound className="h-3 w-3" /> Own Paybill {c.mpesa_shortcode}</span> : <span className="text-xs text-slate-500">Platform's</span>) },
    { key: 'subscription', label: 'Subscription', render: (c) => {
      const sub = subs.get(c.id)
      if (!sub) return <span className="text-xs text-slate-500">—</span>
      const [label, tone] = SUBSCRIPTION[sub.status]
      return (
        <span className="flex flex-col items-start gap-0.5">
          <Badge tone={tone}>{label}</Badge>
          {sub.paid_until && sub.status !== 'exempt' && <span className="text-xs text-slate-500">to {date(sub.paid_until)}</span>}
        </span>
      )
    } },
    { key: 'member_count', label: 'Members', className: 'text-right' },
    { key: 'admin_count', label: 'Admins', className: 'text-right' },
    { key: 'created_at', label: 'Added', render: (c) => date(c.created_at) },
    { key: 'id', label: '', render: (c) => (
      <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        <button className="btn-secondary px-2 py-1 text-xs" onClick={() => openOffice(c)} title="Open church office (signed in as you)"><LogIn className="h-4 w-4" /></button>
        <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setAdding(c)} title="Add an admin"><UserPlus className="h-4 w-4" /></button>
        {subs.get(c.id) && !subs.get(c.id)?.exempt && (
          <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setExtending(c)} title="Extend subscription" aria-label={`Extend ${c.name}'s subscription`}><CalendarPlus className="h-4 w-4" /></button>
        )}
        <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditing(c)} title="Edit"><Pencil className="h-4 w-4" /></button>
        <button className="btn-secondary px-2 py-1 text-xs text-[#8E2F22]" onClick={() => setDeleting(c)} title="Delete" aria-label={`Delete ${c.name}`}><Trash2 className="h-4 w-4" /></button>
      </span>
    ) },
  ]

  return (
    <>
      <PageHeader title="Churches" subtitle="Every church on the platform: its address, payment accounts and admins."
        actions={<button className="btn-primary" onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add a church</button>} />
      <Alert tone="green">{notice}</Alert>
      <Alert>{failed || error?.message}</Alert>
      <Table columns={columns} rows={rows} loading={loading} onRowClick={setEditing}
        empty="No churches yet. Add the first one." />
      {editing && <ChurchForm church={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(c) => {
        setEditing(null)
        setNotice(editing === 'new' ? `${c.name} is live at ${c.url}. Next, add its first admin.` : `${c.name} saved.`)
        reload()
        if (editing === 'new') setAdding(c)
      }} />}
      {deleting && <DeleteChurch church={deleting} onClose={() => setDeleting(null)} onDeleted={() => {
        setNotice(`${deleting.name} was deleted.`)
        setDeleting(null)
        reload()
      }} />}
      {extending && subs.get(extending.id) && <ExtendSubscription sub={subs.get(extending.id)!} onClose={() => setExtending(null)}
        onDone={(paidUntil, months) => {
          setNotice(`${extending.name} has ${months} free ${months === 1 ? 'month' : 'months'}: paid up to ${date(paidUntil)}.`)
          setExtending(null)
          billing.reload()
        }} />}
      {adding && <FirstAdmin church={adding} onClose={() => setAdding(null)} onDone={(signIn) => {
        setAdding(null)
        setNotice(`Admin created. They sign in at ${signIn}`)
        reload()
      }} />}
    </>
  )
}
