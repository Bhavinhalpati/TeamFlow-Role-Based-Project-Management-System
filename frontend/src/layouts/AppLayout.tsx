import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Workflow, BrainCircuit, BarChart3, BriefcaseBusiness, CalendarDays, CheckSquare, ChevronRight, LayoutDashboard, LogOut, Menu, MessageCircle, Moon, ShieldCheck, Sun, Users, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { NotificationCenter } from '../components/NotificationCenter'
import { useAuth } from '../contexts/useAuth'
import { useTheme } from '../contexts/useTheme'
import { getRoleName, hasPermission } from '../lib/permissions'

type SidebarLink = { to: string; label: string; icon: LucideIcon }

export function AppLayout() {
  const { profile, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const workspaceLinks: SidebarLink[] = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    ...(hasPermission(profile, 'projects.view') ? [{ to: '/projects', label: 'Projects', icon: BriefcaseBusiness }] : []),
    ...(hasPermission(profile, 'tasks.view') ? [{ to: '/tasks', label: 'Tasks', icon: CheckSquare }] : []),
    { to: '/chat', label: 'Team chat', icon: MessageCircle },
    ...(hasPermission(profile, 'projects.view') ? [{ to: '/calendar', label: 'Calendar', icon: CalendarDays }] : []),
  ]
  const toolLinks: SidebarLink[] = [
    { to: '/assistant', label: 'AI assistant', icon: BrainCircuit },
    ...(hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view') ? [{ to: '/workload', label: 'Team workload', icon: BarChart3 }] : []),
  ]
  const adminLinks: SidebarLink[] = [
    ...(profile?.role === 'admin' ? [{ to: '/users', label: 'Team members', icon: Users }] : []),
    ...(profile?.role === 'admin' ? [{ to: '/roles', label: 'Roles & permissions', icon: ShieldCheck }] : []),
  ]
  const navigationSections = [
    { label: 'Workspace', links: workspaceLinks },
    { label: 'Tools', links: toolLinks },
    ...(adminLinks.length ? [{ label: 'Administration', links: adminLinks }] : []),
  ]
  const initials = profile?.full_name?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'TF'
  const profileName = profile?.full_name?.trim() || 'Team member'
  const closeMenu = () => setMobileOpen(false)

  return <div className="min-h-screen bg-canvas text-ink">
    {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={closeMenu} />}
    <aside aria-label="Primary sidebar" className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col overflow-y-auto bg-[#172b43] px-3 py-4 text-white transition-transform duration-200 lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center justify-between px-2 py-1">
        <NavLink to="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20" onClick={closeMenu}>
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-white"><Workflow size={20} strokeWidth={2.2} /></span>
          <span className="text-lg font-bold tracking-tight text-white">TeamFlow</span>
        </NavLink>
        <button aria-label="Close navigation" className="rounded-lg p-2 text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20 lg:hidden" onClick={closeMenu}><X size={19} /></button>
      </div>
      <nav aria-label="Primary navigation" className="sidebar-nav mt-8 flex-1 space-y-6 pb-5">
        {navigationSections.map(({ label, links }) => <section key={label} aria-labelledby={`sidebar-section-${label.toLowerCase()}`}>
          <h2 id={`sidebar-section-${label.toLowerCase()}`} className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.14em] text-slate-400">{label}</h2>
          <div className="space-y-0.5">
            {links.map(({ to, label: linkLabel, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={closeMenu} className={({ isActive }) => `group flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20 ${isActive ? 'bg-white text-[#172b43]' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
              {({ isActive }) => <>
                <Icon aria-hidden="true" size={17} strokeWidth={2} className={`shrink-0 transition-colors ${isActive ? 'text-brand' : 'text-slate-400 group-hover:text-white'}`} />
                <span className="min-w-0 flex-1 truncate">{linkLabel}</span>
              </>}
            </NavLink>)}
          </div>
        </section>)}
      </nav>
      <div className="mt-auto space-y-2 border-t border-white/15 pt-4">
        <NavLink to="/profile" onClick={closeMenu} aria-label={`Profile settings for ${profile?.full_name ?? 'your account'}`} className={({ isActive }) => `group flex min-h-14 items-center gap-3 rounded-lg border px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20 ${isActive ? 'border-white/20 bg-white/10' : 'border-transparent hover:bg-white/10'}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-100 text-xs font-bold text-sky-900">{initials}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{profile?.full_name ?? 'Team member'}</span>
            <span className="mt-0.5 block truncate text-xs text-slate-300">{getRoleName(profile)}</span>
          </span>
          <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-slate-400" />
        </NavLink>
        <button onClick={async () => { await signOut(); navigate('/login') }} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-[13px] font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20">
          <LogOut aria-hidden="true" size={17} /> Sign out
        </button>
      </div>
    </aside>
    <div className="workspace-shell min-h-screen lg:pl-[248px]">
      <header className="app-header sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-pale text-brand sm:hidden"><Workflow size={17} /></div>
            <div className="truncate text-base font-bold tracking-tight text-ink sm:hidden">TeamFlow</div>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-sm font-semibold text-ink">Good to have you here, <span className="font-bold">{profileName.split(/\s+/)[0]}</span></p>
              <p className="mt-0.5 text-xs text-muted">Your project workspace</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              aria-pressed={theme === 'dark'}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-brand/30 hover:bg-slate-50 hover:text-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15"
            >
              {theme === 'light' ? <Moon aria-hidden="true" size={18} /> : <Sun aria-hidden="true" size={18} />}
            </button>
            <NotificationCenter />
            <div aria-hidden="true" className="mx-1 hidden h-8 w-px bg-slate-200 sm:block" />
            <NavLink to="/profile" aria-label={`Open profile settings for ${profileName}`} className="group flex min-h-11 items-center gap-2 rounded-xl p-1.5 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 sm:gap-2.5 sm:pr-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-bold text-slate-800">{initials}</span>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-36 truncate text-sm font-semibold leading-5 text-ink group-hover:text-brand">{profileName}</span>
                <span className="block text-xs leading-4 text-muted">{getRoleName(profile)}</span>
              </span>
            </NavLink>
          </div>
        </div>
      </header>
      <main className="app-content mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8 xl:px-9"><Outlet /></main>
    </div>
  </div>
}
