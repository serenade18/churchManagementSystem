import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { type LucideIcon, Check, Church, ChevronRight, FileText, HeartHandshake, LogOut, MessageSquareMore, Receipt, UserRound } from 'lucide-react'
import { Alert, Field, Modal, Spinner } from '../../components/ui'
import { AuthAlert, CodeInput, MemberAuthLayout, MemberFooter, ResendCode, authLabel, authPrimary, churchPhoto, maskPhone, shade, useCountdown } from '../../components/AuthShell'
import Logo, { PoweredBy } from '../../components/Logo'
import { branding } from '../../lib/theme'
import { errorMessage, request } from '../../lib/api'
import { currencyMoney, date, money } from '../../lib/format'
import { portalGet, portalRequest, portalToken } from '../../lib/portal'
import type { PortalChurch, PortalGift, PortalGiving, PortalMe } from '../../types'
import { LANDING } from '../../lib/landingPhotos'

type QuickAction = [LucideIcon, string, { to: string; target?: string; onClick?: undefined } | { onClick: () => void; to?: undefined; target?: undefined }]

const RESEND_SECONDS = 60

/** Sign in with a phone number and the code we SMS to it. */
function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [phone, setPhone] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try { await action() } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }
  const [wait, restartWait] = useCountdown(RESEND_SECONDS)
  const send = (e?: FormEvent) => {
    e?.preventDefault()
    run(async () => {
      const res = await request<{ detail: string; phone_number: string }>('/portal/login/', { method: 'POST', body: { phone_number: phone }, auth: false })
      setSentTo(res.phone_number)
      setNote(res.detail)
      restartWait()
    })
  }
  const verify = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      const res = await request<{ token: string }>('/portal/verify/', { method: 'POST', body: { phone_number: sentTo, code }, auth: false })
      portalToken.set(res.token)
      onSignedIn()
    })
  }

  const changeNumber = () => { setSentTo(null); setCode(''); setError('') }
  const photo = churchPhoto(LANDING.memberGiving)

  if (sentTo) return (
    <MemberAuthLayout photo={photo} compact back={changeNumber}>
      <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><MessageSquareMore className="h-6 w-6" aria-hidden="true" /></span>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-[32px] font-semibold leading-[1.1] tracking-[-0.015em] text-mk-forest">Enter the code</h1>
        <p className="text-mk-muted">We sent a 6-digit code by SMS to <span className="whitespace-nowrap font-semibold text-mk-forest">{maskPhone(sentTo)}</span>.</p>
      </div>
      {note && <p role="status" className="sr-only">{note}</p>}
      <AuthAlert>{error}</AuthAlert>
      <form onSubmit={verify} className="flex flex-col gap-[18px]">
        <CodeInput id="portal-code" label="6-digit code" value={code} onChange={setCode} autoFocus invalid={!!error} />
        <button className={authPrimary} disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
      <div className="flex flex-col items-center gap-1">
        <ResendCode seconds={wait} onResend={() => { setCode(''); send() }} busy={busy} />
        <button type="button" className="min-h-11 text-[15px] font-semibold text-brand-700 hover:underline" onClick={changeNumber}>Use a different number</button>
      </div>
      <p className="mt-auto rounded-[14px] border border-mk-border bg-white px-4 py-3.5 text-[13px] text-mk-muted">The code works once and expires in 10 minutes. The church will never ask you for it.</p>
    </MemberAuthLayout>
  )

  return (
    <MemberAuthLayout photo={photo}>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.015em] text-mk-forest">My giving</h1>
        <p className="text-mk-muted">Sign in with your phone. No password needed.</p>
      </div>
      <AuthAlert>{error}</AuthAlert>
      <form onSubmit={send} className="flex flex-col gap-3.5">
        <label htmlFor="portal-phone" className={authLabel}>Your phone number</label>
        <div className="flex h-14 overflow-hidden rounded-[14px] border border-mk-border bg-white focus-within:border-2 focus-within:border-brand-600">
          <span className="flex items-center border-r border-mk-border bg-mk-ivory px-3.5 font-semibold text-mk-forest" aria-hidden="true">+254</span>
          <input id="portal-phone" type="tel" required autoFocus inputMode="tel" autoComplete="tel" placeholder="712 345 678" aria-describedby="portal-phone-hint"
            value={phone} onChange={(e) => setPhone(e.target.value)} className="min-w-0 flex-1 bg-transparent px-3.5 text-lg text-mk-forest outline-none" />
        </div>
        <span id="portal-phone-hint" className="text-[13px] text-mk-muted">The number the church has for you, or the one you give with.</span>
        <button className={`${authPrimary} mt-1`} disabled={busy}>{busy ? 'Sending…' : 'Send me a code'}</button>
      </form>
      <ul className="flex flex-col gap-2 text-sm text-mk-slate">
        {['Every gift, with its receipt', 'Your yearly giving statement', 'Every church you belong to, in one place'].map((perk) => (
          <li key={perk} className="flex items-center gap-2.5"><Check className="h-4 w-4 flex-none text-brand-700" strokeWidth={2.5} aria-hidden="true" />{perk}</li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-3.5">
        <Link to="/register" className="inline-flex min-h-12 items-center justify-center rounded-full border border-mk-border bg-white px-5 text-[15px] font-semibold text-mk-forest hover:border-brand-200">Not a member yet? Join the church</Link>
        <MemberFooter />
      </div>
    </MemberAuthLayout>
  )
}

/** Whether the screen is desktop-wide (Tailwind's lg), following resizes. */
function useDesktop() {
  const query = '(min-width: 1024px)'
  const [desktop, setDesktop] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const list = window.matchMedia?.(query)
    if (!list) return
    const change = () => setDesktop(list.matches)
    list.addEventListener('change', change)
    return () => list.removeEventListener('change', change)
  }, [])
  return desktop
}

function Stat({ label, value, hint, at }: { label: string; value: string | number; hint?: string; at: number }) {
  return (
    <div className="mk-rise min-w-0 rounded-2xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur-sm" style={{ '--delay': `${at}ms` } as CSSProperties}>
      <p className="text-[13px] text-white/75">{label}</p>
      <p className="mt-1 truncate font-display text-2xl font-semibold text-white lg:text-[28px]">{value}</p>
      {hint && <p className="mt-0.5 truncate text-[13px] text-white/70">{hint}</p>}
    </div>
  )
}

function Gift({ g }: { g: PortalGift }) {
  return (
    <div className="flex items-center gap-3.5 py-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><HeartHandshake className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-mk-forest">{g.project || g.donation_type}</p>
        <p className="truncate text-[13px] text-mk-muted">{date(g.date)} · {g.channel} · {g.church}</p>
      </div>
      <div className="text-right">
        <p className="whitespace-nowrap font-semibold text-mk-forest">{g.paid_currency ? currencyMoney(g.paid_amount, g.paid_currency) : money(g.amount)}</p>
        <Link to={`/me/receipt/${g.id}`} target="_blank" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline"><Receipt className="h-3.5 w-3.5" aria-hidden="true" /> Receipt</Link>
      </div>
    </div>
  )
}

function GivingTab() {
  const [year, setYear] = useState('')
  const [data, setData] = useState<PortalGiving | null>(null)
  useEffect(() => { portalGet<PortalGiving>('/portal/giving/', { year }).then(setData).catch(() => setData({ years: [], results: [] })) }, [year])
  if (!data) return <Spinner className="mx-auto my-10 h-6 w-6" />
  const shownYear = year || data.years[0] || new Date().getFullYear()
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <select className="input w-auto" aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">All years</option>
          {data.years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <Link to={`/me/statement?year=${shownYear}`} target="_blank" className="btn-secondary ml-auto"><FileText className="h-4 w-4" /> {shownYear} statement</Link>
      </div>
      {data.results.length
        ? <div className="divide-y divide-mk-border">{data.results.map((g) => <Gift key={g.id} g={g} />)}</div>
        : <p className="py-12 text-center text-[15px] text-mk-muted">No gifts found yet. Gifts made with your phone number or membership number show here.</p>}
    </>
  )
}

function ChurchRow({ church }: { church: PortalChurch }) {
  return (
    <div className="flex items-center gap-3.5 px-4 py-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Church className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-mk-forest">{church.name}</p>
        <p className="text-[13px] text-mk-muted">{church.relationship} · {church.status}</p>
      </div>
      <ChevronRight className="h-5 w-5 text-mk-muted" aria-hidden="true" />
    </div>
  )
}

function ProfileDialog({ me, onClose, onSaved }: { me: PortalMe; onClose: () => void; onSaved: (me: PortalMe) => void }) {
  const [values, setValues] = useState({ name: me.person.name, email: me.person.email })
  const [error, setError] = useState('')
  const save = async () => {
    try { onSaved(await portalRequest<PortalMe>('/portal/me/', { method: 'PATCH', body: values })) } catch (e) { setError(errorMessage(e)) }
  }
  return (
    <Modal open onClose={onClose} title="My profile"
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
      <Alert>{error}</Alert>
      <div className="space-y-4">
        <Field label="Phone number" hint="This is how you sign in."><input className="input bg-slate-50" disabled value={me.person.phone_number} /></Field>
        <Field label="Name"><input className="input" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" type="email" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} /></Field>
        <p className="text-xs text-slate-500">This changes your portal profile only. To update your church records, contact the church office.</p>
      </div>
    </Modal>
  )
}

/** The member portal at /me (MKanisa ID): everything linked to the signed-in phone number. */
export default function Portal() {
  const [signedIn, setSignedIn] = useState(Boolean(portalToken.get()))
  const [me, setMe] = useState<PortalMe | null>(null)
  const [tab, setTab] = useState<'overview' | 'giving' | 'churches'>('overview')
  const [editing, setEditing] = useState(false)

  const load = useCallback(() => portalGet<PortalMe>('/portal/me/').then(setMe).catch(() => setSignedIn(Boolean(portalToken.get()))), [])
  useEffect(() => { if (signedIn) load() }, [signedIn, load])
  useEffect(() => {
    const out = () => { setSignedIn(false); setMe(null) }
    window.addEventListener('mk:portal-signed-out', out)
    return () => window.removeEventListener('mk:portal-signed-out', out)
  }, [])

  const signOut = async () => {
    await portalRequest('/portal/logout/', { method: 'POST' }).catch(() => {})
    portalToken.clear()
    setSignedIn(false)
    setMe(null)
  }

  const desktop = useDesktop()
  if (!signedIn) return <SignIn onSignedIn={() => setSignedIn(true)} />
  if (!me) return <MemberShell onSignOut={signOut}><Spinner className="mx-auto mt-20 h-8 w-8" /></MemberShell>

  const first = (me.person.name || '').split(' ')[0]
  // Desktops show the quick actions and churches beside the list, so there is no Overview tab.
  const shown = desktop && tab === 'overview' ? 'giving' : tab
  const tabs = ([['overview', 'Overview'], ['giving', 'Giving'], ['churches', 'Churches']] as const).filter(([key]) => !desktop || key !== 'overview')
  const last = me.giving.last_gift
  const actions: QuickAction[] = [
    [HeartHandshake, 'Give', { to: '/give' }],
    [FileText, 'Statement', { to: `/me/statement?year=${me.giving.year}`, target: '_blank' }],
    [UserRound, 'My profile', { onClick: () => setEditing(true) }],
  ]
  const quickActions = (
    <div className="grid grid-cols-3 gap-3">
      {actions.map(([Icon, label, props]) => {
        const cls = 'flex flex-col items-center gap-2 rounded-2xl border border-mk-border bg-white py-4 text-sm font-medium text-mk-forest transition hover:-translate-y-0.5 hover:border-brand-200'
        const icon = <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" aria-hidden="true" /></span>
        return props.to
          ? <Link key={label} className={cls} to={props.to} target={props.target}>{icon}{label}</Link>
          : <button key={label} type="button" className={cls} onClick={props.onClick}>{icon}{label}</button>
      })}
    </div>
  )
  const churchList = me.churches.length
    ? <div className="divide-y divide-mk-border overflow-hidden rounded-2xl border border-mk-border bg-white">{me.churches.map((c) => <button key={c.id} type="button" className="block w-full text-left hover:bg-mk-ivory" onClick={() => setTab('churches')}><ChurchRow church={c} /></button>)}</div>
    : <p className="rounded-2xl border border-dashed border-mk-border bg-white p-4 text-[15px] text-mk-slate">
        This phone number isn't on a church's member list yet. <Link to="/register" className="font-medium text-brand-700 hover:underline">Register with the church</Link> and, once approved, it shows here.
      </p>
  const sideHeading = 'mb-3 font-display text-lg font-semibold text-mk-forest'

  return (
    <MemberShell onSignOut={signOut} band={
      <>
        <div className="mk-rise flex flex-col gap-2">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/80">Member portal</p>
          <h1 className="break-words font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.015em] lg:text-[48px]">Welcome{first ? `, ${first}` : ''}!</h1>
          <p className="text-white/85 lg:text-[17px]">Your faith community, in one place.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
          <Stat at={150} label="My giving this year" value={money(me.giving.year_total)} />
          <Stat at={250} label="My churches" value={me.churches.length} />
          <div className="col-span-2 lg:col-span-1">
            <Stat at={350} label="Latest gift" value={last ? (last.paid_currency ? currencyMoney(last.paid_amount, last.paid_currency) : money(last.amount)) : '—'}
              hint={last ? `${last.project || last.donation_type} · ${date(last.date)}` : 'No gifts yet'} />
          </div>
        </div>
      </>
    }>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
        <section className="min-w-0 rounded-[24px] border border-mk-border bg-white p-5 shadow-[0_2px_4px_rgba(16,43,39,0.04),0_30px_60px_-40px_rgba(16,43,39,0.3)] sm:p-7">
          <div className={`grid gap-1 rounded-full bg-mk-mist p-1 ${tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`} role="tablist">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={shown === key} onClick={() => setTab(key)}
                className={`rounded-full py-2 text-sm font-medium transition ${shown === key ? 'bg-white text-mk-forest shadow-sm' : 'text-mk-muted hover:text-mk-forest'}`}>{label}</button>
            ))}
          </div>

          <div className="mt-6">
            {shown === 'overview' && (
              <>
                <h2 className={sideHeading}>Quick actions</h2>
                {quickActions}
                <h2 className={`${sideHeading} mt-7`}>My churches</h2>
                {churchList}
                {last && (
                  <>
                    <h2 className={`${sideHeading} mb-1 mt-7`}>Latest gift</h2>
                    <Gift g={last} />
                  </>
                )}
              </>
            )}
            {shown === 'giving' && <GivingTab />}
            {shown === 'churches' && (
              me.churches.length ? me.churches.map((c) => (
                <div key={c.id} className="mb-3 overflow-hidden rounded-2xl border border-mk-border">
                  <ChurchRow church={c} />
                  <div className="flex flex-wrap gap-2 border-t border-mk-border px-4 py-2.5 text-sm">
                    <a href={c.url} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">Visit the church's site</a>
                    <span className="text-mk-border">·</span>
                    <Link to={`/me/statement?year=${me.giving.year}&church=${c.id}`} target="_blank" className="font-medium text-brand-700 hover:underline">{me.giving.year} statement</Link>
                  </div>
                  <div className="divide-y divide-mk-border border-t border-mk-border">
                    {c.memberships.map((m) => (
                      <div key={m.membership_number} className="grid grid-cols-2 gap-2 px-4 py-3 text-sm sm:grid-cols-4">
                        <p><span className="block text-xs text-mk-muted">Name</span>{m.full_name}</p>
                        <p><span className="block text-xs text-mk-muted">Membership no.</span><span className="font-mono">{m.membership_number}</span></p>
                        <p><span className="block text-xs text-mk-muted">Branch</span>{m.branch || '—'}</p>
                        <p><span className="block text-xs text-mk-muted">Member since</span>{date(m.date_joined)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )) : <p className="py-12 text-center text-[15px] text-mk-muted">No church memberships linked to this phone number yet.</p>
            )}
          </div>
        </section>

        {desktop && (
          <aside className="flex flex-col gap-8">
            <div>
              <h2 className={sideHeading}>Quick actions</h2>
              {quickActions}
            </div>
            <div>
              <h2 className={sideHeading}>My churches</h2>
              {churchList}
            </div>
          </aside>
        )}
      </div>
      {editing && <ProfileDialog me={me} onClose={() => setEditing(false)} onSaved={(data) => { setMe(data); setEditing(false) }} />}
    </MemberShell>
  )
}

/** The signed-in portal's frame: a header, the church's photograph as a welcome band, then the page. */
function MemberShell({ band, onSignOut, children }: { band?: ReactNode; onSignOut: () => void; children: ReactNode }) {
  const photo = churchPhoto(LANDING.churchCover)
  return (
    <div className="flex min-h-screen flex-col bg-mk-ivory font-body text-base leading-relaxed text-mk-slate">
      <header className="sticky top-0 z-30 border-b border-mk-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center gap-4 px-4 py-3 sm:px-8">
          <Link to="/" className="flex min-w-0 items-center gap-3 text-mk-forest">
            <Logo tile className="h-10 w-10" />
            <span className="truncate font-display text-[17px] font-semibold">{branding.name}</span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-7 text-[15px] font-medium sm:flex">
            <Link to="/" className="hover:text-mk-forest">Church website</Link>
            <Link to="/give" className="hover:text-mk-forest">Give</Link>
          </nav>
          <button type="button" onClick={onSignOut} aria-label="Sign out"
            className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-mk-border px-3 text-[15px] font-medium text-mk-forest hover:border-brand-200 sm:ml-0 sm:px-4">
            <LogOut className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>
      {band && (
        <section className="relative overflow-hidden bg-sidebar text-white">
          <img src={photo} alt="" className="mk-kenburns absolute inset-0 h-full w-full object-cover object-[50%_45%]" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${shade(92)} 0%, ${shade(75)} 55%, ${shade(45)} 100%)` }} />
          <div className="relative mx-auto flex max-w-[1200px] flex-col gap-7 px-4 py-9 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:py-14 lg:[&>*:last-child]:w-[620px] lg:[&>*:last-child]:flex-none">{band}</div>
        </section>
      )}
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-7 sm:px-8 lg:py-10">{children}</main>
      <footer className="border-t border-mk-border">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[13px] text-mk-muted sm:px-8">
          <span>© {new Date().getFullYear()} {branding.name}</span>
          <PoweredBy wordmark className="text-mk-muted" />
        </div>
      </footer>
    </div>
  )
}
