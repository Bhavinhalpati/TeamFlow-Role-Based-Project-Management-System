import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Activity, Bell, BriefcaseBusiness, CheckSquare, ChevronDown, LayoutDashboard, LogOut, Menu, ShieldCheck, UserRound, Users, X } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../contexts/useAuth'
import { getRoleName } from '../lib/permissions'

export function AppLayout() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const links = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects', icon: BriefcaseBusiness },
    { to: '/tasks', label: 'Tasks', icon: CheckSquare },
    ...(profile?.role === 'admin' ? [{ to: '/users', label: 'Team members', icon: Users }] : []),
    ...(profile?.role === 'admin' ? [{ to: '/roles', label: 'Roles & permissions', icon: ShieldCheck }] : []),
    { to: '/profile', label: 'Profile settings', icon: UserRound },
  ]
  const closeMenu = () => setMobileOpen(false)

  return <div className="min-h-screen bg-canvas text-ink">
    {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={closeMenu} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-slate-100 bg-white px-5 py-6 transition-transform lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center justify-between px-1">
        <NavLink to="/" className="flex items-center gap-3" onClick={closeMenu}>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white"><Activity size={21} strokeWidth={2.5} /></span>
          <span className="text-xl font-extrabold tracking-tight text-ink">team<span className="text-brand">flow</span></span>
        </NavLink>
        <button className="rounded-lg p-2 text-slate-400 lg:hidden" onClick={closeMenu}><X size={19} /></button>
      </div>
      <p className="mb-3 mt-10 px-3 text-[11px] font-bold uppercase tracking-[.12em] text-slate-400">Workspace</p>
      <nav className="space-y-1">
        {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={closeMenu} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-brand-pale text-brand' : 'text-slate-500 hover:bg-slate-50 hover:text-ink'}`}>
          <Icon size={18} />{label}
        </NavLink>)}
      </nav>
      <div className="mt-auto">
        <div className="mb-4 rounded-2xl bg-gradient-to-br from-brand to-indigo-500 p-4 text-white">
          <p className="text-sm font-bold">Make work flow.</p>
          <p className="mt-1 text-xs leading-5 text-white/75">A shared space for great teams to do their best work.</p>
        </div>
        <button onClick={async () => { await signOut(); navigate('/login') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600">
          <LogOut size={18} /> Sign out
        </button>
      </div>
    </aside>
    <div className="min-h-screen lg:pl-[260px]">
      <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-100 bg-white/90 px-5 backdrop-blur sm:px-8">
        <div className="flex items-center gap-3">
          <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="hidden text-sm text-muted sm:block">Good to have you here, <span className="font-semibold text-ink">{profile?.full_name?.split(' ')[0] ?? 'there'}</span></div>
          <div className="text-sm font-semibold text-ink sm:hidden">TeamFlow</div>
        </div>
        <div className="flex items-center gap-3">
          <button className="relative rounded-xl border border-slate-100 p-2.5 text-slate-500 hover:bg-slate-50" aria-label="Notifications"><Bell size={18} /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500" /></button>
          <div className="hidden h-8 w-px bg-slate-100 sm:block" />
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">{profile?.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() ?? 'TF'}</div>
            <div className="hidden min-w-0 sm:block"><p className="max-w-36 truncate text-sm font-semibold text-ink">{profile?.full_name}</p><p className="text-xs text-muted">{getRoleName(profile)}</p></div>
            <ChevronDown size={15} className="hidden text-slate-400 sm:block" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9"><Outlet /></main>
    </div>
  </div>
}
