import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { type LucideIcon, Boxes, Building2, Church, CreditCard, Eye, CalendarCheck, FolderKanban, HandCoins, HandHeart, KeyRound, LayoutDashboard, Lock, LogOut, Menu, MessageSquare, Receipt, Settings, ShieldCheck, TriangleAlert, Users, Wallet, X } from 'lucide-react'
import { api } from '../lib/api'
import { can, isOwner, roleLabel, seesGroups } from '../lib/access'
import { useAuth } from '../lib/auth'
import Logo from './Logo'
import { branding } from '../lib/theme'
import type { Feature, Page, PaybillPayment, PrayerRequest, Registration, User } from '../types'

type BadgeKey = 'unallocated' | 'registrations' | 'prayer'
type Show = (user: User | null) => boolean

/** One page; several together make a combined menu item with tabs across the top. */
interface NavTab {
  to: string
  label: string
  badge?: BadgeKey
  show?: Show
}

interface NavItem {
  label: string
  icon: LucideIcon
  /** A single page, or the combined pages (the item opens the first one this account sees). */
  tabs: NavTab[]
  end?: boolean
}

interface NavGroup {
  heading?: string
  items: NavItem[]
}

const feature = (f: Feature): Show => (user) => can(user, f)
const page = (to: string, label: string, icon: LucideIcon, show?: Show, badge?: BadgeKey): NavItem => ({ label, icon, tabs: [{ to, label, show, badge }] })

const BADGE_TITLES: Record<BadgeKey, string> = {
  unallocated: 'Payments to allocate', registrations: 'Sign-ups to review', prayer: 'New prayer requests',
}

// The church office, grouped by what the pages are about; each shows to the roles that open it
// (the owner sees all of it). Pages about the same thing share one item, with tabs.
const CHURCH_NAV: NavGroup[] = [
  { items: [page('/dashboard', 'Dashboard', LayoutDashboard, feature('dashboard'))] },
  { heading: 'People', items: [
    { label: 'Members', icon: Users, tabs: [
      { to: '/members', label: 'Members', show: feature('members') },
      { to: '/visitors', label: 'Visitors', show: feature('members') },
      { to: '/registrations', label: 'Registrations', show: feature('registrations'), badge: 'registrations' },
    ] },
    page('/groups', 'Departments & groups', Boxes, seesGroups),
  ] },
  { heading: 'Church life', items: [
    page('/attendance', 'Attendance', CalendarCheck, feature('attendance')),
    page('/prayer-requests', 'Prayer requests', HandHeart, feature('prayer'), 'prayer'),
    page('/sms', 'Bulk SMS', MessageSquare, feature('sms')),
  ] },
  { heading: 'Money', items: [
    { label: 'Giving', icon: HandCoins, tabs: [
      { to: '/donations', label: 'Donations', show: feature('giving') },
      { to: '/paybill', label: 'Paybill', show: feature('paybill'), badge: 'unallocated' },
      { to: '/donation-types', label: 'Donation types', show: feature('donation_types') },
    ] },
    page('/projects', 'Projects', FolderKanban, feature('projects')),
    page('/payments', 'Wallet', Wallet, feature('wallet')),
  ] },
  { heading: 'Administration', items: [
    page('/branches', 'Branches', Building2, feature('branches')),
    page('/users', 'Staff & roles', ShieldCheck, isOwner),
    page('/billing', 'Billing', Receipt, feature('billing')),
    page('/settings', 'Settings', Settings),
  ] },
]

// mkanisa.com's platform admin.
const PLATFORM_NAV: NavGroup[] = [
  { items: [{ ...page('/platform', 'Overview', LayoutDashboard), end: true }] },
  { heading: 'Churches', items: [
    { label: 'Churches', icon: Church, tabs: [
      { to: '/platform/churches', label: 'Churches' },
      { to: '/platform/registrations', label: 'Registrations', badge: 'registrations' },
    ] },
  ] },
  { heading: 'Money', items: [
    page('/platform/payments', 'Payments', CreditCard),
    page('/platform/billing', 'Billing', Receipt),
  ] },
  { heading: 'Platform', items: [
    page('/platform/sms', 'SMS', MessageSquare),
    page('/platform/integrations', 'Integrations', KeyRound),
    page('/users', 'Platform admins', ShieldCheck),
    page('/settings', 'Settings', Settings),
  ] },
]

/** On ``to``, or a page under it (e.g. /members/12). */
const onPage = (pathname: string, to: string, end = false) => pathname === to || (!end && pathname.startsWith(`${to}/`))

const usd = (value: string) => `USD ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const shortDate = (value: string | null) => (value ? new Date(value).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }) : '')

/** A warning above every page while the church's mKanisa subscription is owed. */
function SubscriptionBanner({ user }: { user: User | null }) {
  const billing = user?.billing
  if (!billing || !['due', 'overdue', 'closed'].includes(billing.status)) return null
  const payer = can(user, 'billing')
  const text = billing.status === 'due' ? <><strong>Your mKanisa subscription is due:</strong> {usd(billing.owed_usd)}.</>
    : billing.status === 'overdue' ? <><strong>Your mKanisa subscription is overdue:</strong> {usd(billing.owed_usd)}. Pay by {shortDate(billing.closes_on)} to keep the office open.</>
      : <><strong>The church office is closed</strong> until the mKanisa subscription ({usd(billing.owed_usd)}) is paid.</>
  return (
    <div className={`mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-4 py-3 text-sm text-slate-700 ${billing.status === 'closed' ? 'border-[#F0C7BF] bg-[#FBEDEA]' : 'border-[#EADCB8] bg-[#FBF4E4]'}`}>
      <TriangleAlert className={`h-4 w-4 shrink-0 ${billing.status === 'closed' ? 'text-[#8E2F22]' : 'text-[#8A5A00]'}`} />
      <span className="flex-1">{text}{!payer && ' Ask the church owner or treasurer to pay.'}</span>
      {payer && <Link to="/billing" className="font-semibold text-brand-700 hover:underline">Pay now</Link>}
    </div>
  )
}

/** In place of a page while the office is closed for an unpaid subscription. */
function ClosedOffice({ payer }: { payer: boolean }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <Lock className="mx-auto h-8 w-8 text-mk-muted" />
      <h1 className="mt-3 font-display text-2xl font-semibold text-mk-forest">The office is closed</h1>
      <p className="mt-2 text-[15px] text-mk-slate">
        Your church's mKanisa subscription is unpaid. Your public page and giving still work; the office opens again as soon as it's paid.
      </p>
      {payer ? <Link to="/billing" className="btn-primary mt-5 inline-flex">Go to Billing</Link>
        : <p className="mt-4 text-sm text-slate-600">Ask the church owner or treasurer to pay.</p>}
    </div>
  )
}

const initials = (user: User | null) =>
  ((user?.first_name?.[0] || '') + (user?.last_name?.[0] || '') || user?.username?.[0] || '?').toUpperCase()

/** Under the name in the sidebar: "Owner", or the roles held. */
function roleSummary(user: User | null) {
  if (branding.platform) return 'Platform admin'
  if (!user) return ''
  if (user.is_platform_admin) return 'mKanisa platform admin'
  if (user.is_owner) return 'Owner'
  return user.roles?.length ? user.roles.map((r) => roleLabel(r.role)).join(' · ') : user.led_groups ? 'Team lead' : 'No role yet'
}

export default function Layout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [counts, setCounts] = useState({ unallocated: 0, registrations: 0, prayer: 0 })
  const location = useLocation()

  // Badges: Paybill payments waiting to be allocated, sign-ups waiting for review; on the platform,
  // churches whose owner hasn't confirmed their phone yet.
  useEffect(() => {
    if (branding.platform) {
      const loadWaiting = () => api.get<{ stats: { waiting: number } }>('/platform/registrations/', { status: 'waiting' })
        .then((d) => setCounts((c) => ({ ...c, registrations: d.stats.waiting }))).catch(() => {})
      loadWaiting()
      window.addEventListener('platform:registrations-changed', loadWaiting)
      return () => window.removeEventListener('platform:registrations-changed', loadWaiting)
    }
    const loadPaybill = () => api.get<Page<PaybillPayment>>('/cms/paybill-payments/', { status: 'unallocated', page_size: 1 })
      .then((d) => setCounts((c) => ({ ...c, unallocated: d.count }))).catch(() => {})
    const loadRegistrations = () => api.get<Page<Registration>>('/cms/registrations/', { status: 'pending', page_size: 1 })
      .then((d) => setCounts((c) => ({ ...c, registrations: d.count }))).catch(() => {})
    const loadPrayer = () => api.get<Page<PrayerRequest>>('/cms/prayer-requests/', { status: 'new', page_size: 1 })
      .then((d) => setCounts((c) => ({ ...c, prayer: d.count }))).catch(() => {})
    if (can(user, 'paybill')) loadPaybill()
    if (can(user, 'registrations')) loadRegistrations()
    if (can(user, 'prayer')) loadPrayer()
    window.addEventListener('cms:paybill-changed', loadPaybill)
    window.addEventListener('cms:registrations-changed', loadRegistrations)
    window.addEventListener('cms:prayer-changed', loadPrayer)
    return () => {
      window.removeEventListener('cms:paybill-changed', loadPaybill)
      window.removeEventListener('cms:registrations-changed', loadRegistrations)
      window.removeEventListener('cms:prayer-changed', loadPrayer)
    }
  }, [location.pathname, user])
  const platform = branding.platform
  // Closed for an unpaid subscription: only Billing and Settings open (platform admins still get in).
  const closedHere = !platform && user?.billing?.status === 'closed' && !user.is_platform_admin
    && !['/billing', '/settings'].includes(location.pathname)
  // The menu for this account: tabs it can't open are dropped, then items and groups left empty.
  const groups = (platform ? PLATFORM_NAV : CHURCH_NAV)
    .map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, tabs: i.tabs.filter((t) => !t.show || t.show(user)) })).filter((i) => i.tabs.length) }))
    .filter((g) => g.items.length)
  const isActive = (item: NavItem) => item.tabs.some((t) => onPage(location.pathname, t.to, item.end))
  const current = groups.flatMap((g) => g.items).find(isActive)
  const badgeCount = (tabs: NavTab[]) => tabs.reduce((n, t) => n + (t.badge ? counts[t.badge] : 0), 0)

  const sidebar = (
    <div className={`flex h-full flex-col ${platform ? 'bg-mk-midnight text-mk-ivory/75' : 'bg-sidebar text-brand-100'}`}>
      {platform ? (
        // mKanisa's own: the ivory wordmark and the gold Platform admin badge
        <div className="flex flex-col gap-3 px-6 pb-6 pt-7">
          <img src="/logo-ivory.png" alt="mKanisa" className="h-7 w-auto self-start" />
          <span className="self-start rounded-full border border-mk-gold/45 bg-mk-gold/12 px-2.5 py-1 text-xs font-semibold text-mk-amber">Platform admin</span>
        </div>
      ) : (
        <div className="flex items-center gap-3 px-5 py-6">
          <Logo tile className="h-10 w-10" />
          <div className="min-w-0 leading-tight">
            <p className="font-display font-semibold text-white">{branding.name}</p>
            <p className="text-xs text-white/65">Church office</p>
          </div>
        </div>
      )}
      <nav className="flex-1 overflow-y-auto px-3.5 pb-3">
        {groups.map((group, gi) => (
          <div key={group.heading || gi} className={gi ? 'mt-5' : ''}>
            {group.heading && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">{group.heading}</p>}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const { label, icon: Icon, tabs } = item
                const active = isActive(item)
                const count = badgeCount(tabs)
                return (
                  <Link
                    key={label}
                    to={tabs[0].to}
                    onClick={() => setOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] font-medium transition ${active
                      ? (platform ? 'bg-mk-mint/15 font-semibold text-white [&>svg]:text-mk-mint' : 'bg-primary font-semibold text-on-primary')
                      : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                  >
                    <Icon className="h-[18px] w-[18px]" />{label}
                    {count > 0 && (
                      <span className={`ml-auto min-w-[22px] rounded-full px-[7px] text-center text-xs font-bold leading-[22px] ${platform ? 'bg-mk-gold text-mk-forest' : 'bg-white text-sidebar'}`}
                        title={platform ? 'Churches waiting on their owner' : tabs.filter((t) => t.badge && counts[t.badge]).map((t) => BADGE_TITLES[t.badge!]).join(', ')}>{count}</span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="mx-3.5 flex items-center gap-3 border-t border-white/15 px-1.5 py-4">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white text-sm font-bold text-sidebar" aria-hidden="true">{initials(user)}</span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-semibold text-white">{user?.first_name ? `${user.first_name} ${user.last_name}` : user?.username}</span>
          <span className="truncate text-xs text-white/65">{roleSummary(user)}</span>
        </span>
        <button onClick={logout} title="Sign out" className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="relative h-full w-64">{sidebar}</div>
          <button className="absolute left-66 top-4 text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X /></button>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-sidebar px-4 py-3 text-white lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-6 w-6" /></button>
          <Logo tile className="h-8 w-8" />
          <span className="font-display font-semibold">{branding.name}</span>
        </header>
        <main className="mx-auto max-w-[1240px] p-4 font-body sm:p-6 lg:px-10 lg:py-8">
          {user?.view_only && (
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-slate-700">
              <Eye className="h-4 w-4 shrink-0 text-brand-700" />
              <span>
                {user.username === 'demo'
                  ? <><strong>Demo, view only.</strong> Look around freely: everything here is sample data, and changes are turned off.</>
                  : <><strong>View only.</strong> Your role lets you look, but not change anything.</>}
              </span>
            </div>
          )}
          {!platform && user?.is_platform_admin && (
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#EADCB8] bg-[#FBF4E4] px-4 py-3 text-sm text-slate-700">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#8A5A00]" />
              <span>
                <strong>Platform admin.</strong> You're in {branding.name}'s office as an mKanisa platform admin, with full access. Changes are recorded as you.
              </span>
            </div>
          )}
          {!platform && <SubscriptionBanner user={user} />}
          {!closedHere && current && current.tabs.length > 1 && (
            <nav aria-label={current.label} className="mb-6 flex gap-1 overflow-x-auto border-b border-mk-border">
              {current.tabs.map((t) => (
                <NavLink key={t.to} to={t.to}
                  className={({ isActive }) => `-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition ${isActive || onPage(location.pathname, t.to)
                    ? 'border-brand-600 text-mk-forest' : 'border-transparent text-mk-muted hover:text-mk-forest'}`}>
                  {t.label}
                  {t.badge && counts[t.badge] > 0 && <span className="min-w-[20px] rounded-full bg-brand-50 px-1.5 text-center text-xs font-bold leading-5 text-brand-700">{counts[t.badge]}</span>}
                </NavLink>
              ))}
            </nav>
          )}
          {closedHere ? <ClosedOffice payer={can(user, 'billing')} /> : <Outlet />}
        </main>
      </div>
    </div>
  )
}
