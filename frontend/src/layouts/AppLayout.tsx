import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Star,
  Sun,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NotificationCenter } from '../components/NotificationCenter'
import { useAuth } from '../contexts/useAuth'
import { useTheme } from '../contexts/useTheme'
import { getAiRolePolicySummary } from '../lib/aiGuardrails'
import { getRoleName, hasPermission, normalizeRole } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { ProjectStatus } from '../types'

type SidebarLink = { to: string; label: string; icon: LucideIcon }
type QuickProject = { id: string; project_name: string; status: ProjectStatus; manager_id: string | null }

const ROUTE_LABELS: Record<string, string> = {
  '/': 'Overview',
  '/projects': 'Projects',
  '/tasks': 'Tasks',
  '/chat': 'Team chat',
  '/calendar': 'Calendar',
  '/assistant': 'AI assistant',
  '/workload': 'Team workload',
  '/users': 'Team members',
  '/roles': 'Roles & permissions',
  '/profile': 'Profile & settings',
}

const SIDEBAR_COLLAPSE_STORAGE_KEY = 'teamflow_sidebar_collapsed'

type SidebarTooltipState = {
  label: string
  top: number
  left: number
}

export function AppLayout({ children }: { children?: ReactNode } = {}) {
  const { profile, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [sidebarTooltip, setSidebarTooltip] = useState<SidebarTooltipState | null>(null)
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandQuery, setCommandQuery] = useState('')
  const [favoriteProjects, setFavoriteProjects] = useState<QuickProject[]>([])
  const [guardrailPinned, setGuardrailPinned] = useState(false)
  const [guardrailHovered, setGuardrailHovered] = useState(false)
  const guardrailContainerRef = useRef<HTMLDivElement>(null)

  const compactDesktop = isCollapsed && !mobileOpen

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, String(isCollapsed))
    } catch {
      // Ignore storage quota / privacy mode restrictions cleanly.
    }
  }, [isCollapsed])

  const rolePolicy = useMemo(() => getAiRolePolicySummary(profile), [profile])
  const currentRouteTitle = ROUTE_LABELS[location.pathname] ?? 'Overview'

  const workspaceLinks: SidebarLink[] = useMemo(
    () => [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      ...(hasPermission(profile, 'projects.view') ? [{ to: '/projects', label: 'Projects', icon: BriefcaseBusiness }] : []),
      ...(hasPermission(profile, 'tasks.view') ? [{ to: '/tasks', label: 'Tasks', icon: CheckSquare }] : []),
      { to: '/chat', label: 'Team chat', icon: MessageCircle },
      ...(hasPermission(profile, 'projects.view') ? [{ to: '/calendar', label: 'Calendar', icon: CalendarDays }] : []),
    ],
    [profile],
  )
  const toolLinks: SidebarLink[] = useMemo(
    () => [
      { to: '/assistant', label: 'AI assistant', icon: BrainCircuit },
      ...(hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view')
        ? [{ to: '/workload', label: 'Team workload', icon: BarChart3 }]
        : []),
    ],
    [profile],
  )
  const normalizedRole = normalizeRole(profile?.role)
  const adminLinks: SidebarLink[] = useMemo(
    () => [
      ...(normalizedRole === 'admin' ? [{ to: '/users', label: 'Team members', icon: Users }] : []),
      ...(normalizedRole === 'admin' ? [{ to: '/roles', label: 'Roles & permissions', icon: ShieldCheck }] : []),
    ],
    [normalizedRole],
  )
  const navigationSections = useMemo(
    () => [
      { label: 'Workspace', links: workspaceLinks },
      { label: 'Tools', links: toolLinks },
      ...(adminLinks.length ? [{ label: 'Administration', links: adminLinks }] : []),
    ],
    [workspaceLinks, toolLinks, adminLinks],
  )

  const commandItems = useMemo(
    () => [
      ...navigationSections.flatMap((section) =>
        section.links.map((link) => ({ ...link, category: section.label })),
      ),
      { to: '/profile', label: 'Profile & workspace settings', icon: ShieldCheck, category: 'Account' },
    ],
    [navigationSections],
  )

  const filteredCommandItems = useMemo(() => {
    const query = commandQuery.trim().toLowerCase()
    if (!query) return commandItems
    return commandItems.filter(
      (item) => item.label.toLowerCase().includes(query) || item.category.toLowerCase().includes(query),
    )
  }, [commandItems, commandQuery])

  useEffect(() => {
    if (!profile?.id || !hasPermission(profile, 'projects.view')) return
    let active = true
    void supabase
      .from('projects')
      .select('id, project_name, status, manager_id')
      .order('created_at', { ascending: false })
      .limit(8)
      .then(
        ({ data, error: projectsError }) => {
          if (!active || projectsError || !data) return
          const rows = (data as QuickProject[]).filter((project) =>
            normalizedRole === 'manager' ? project.manager_id === profile.id : true,
          )
          setFavoriteProjects(rows.slice(0, 4))
        },
        () => {
          // Ignore sidebar quick-project fetch failure gracefully.
        },
      )
    return () => {
      active = false
    }
  }, [normalizedRole, profile])

  useEffect(() => {
    if (!guardrailPinned) return
    const onPointerDown = (event: globalThis.MouseEvent) => {
      if (guardrailContainerRef.current && !guardrailContainerRef.current.contains(event.target as Node)) {
        setGuardrailPinned(false)
      }
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setGuardrailPinned(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onEscape)
    }
  }, [guardrailPinned])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((prev) => !prev)
      } else if (event.key === 'Escape') {
        setCommandOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const initials =
    profile?.full_name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'TF'
  const profileName = profile?.full_name?.trim() || 'Team member'
  const firstName = profileName.split(/\s+/)[0] || 'there'
  const roleLabel = getRoleName(profile)
  const closeMenu = () => setMobileOpen(false)
  const toggleCollapse = () => {
    setSidebarTooltip(null)
    setIsCollapsed((prev) => !prev)
  }
  const showRailTooltip = (label: string, target: HTMLElement) => {
    if (!compactDesktop) return
    const rect = target.getBoundingClientRect()
    setSidebarTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    })
  }
  const clearRailTooltip = () => setSidebarTooltip(null)
  const openCommand = () => {
    setCommandQuery('')
    setCommandOpen(true)
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#050507] dark:text-white">
      {mobileOpen && (
        <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden" onClick={closeMenu} />
      )}

      {/* Pitch-Black Obsidian Architectural Sidebar (Expanded w-64 / Collapsed w-[72px]) */}
      <aside
        data-obsidian="true"
        aria-label="Primary sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-white/[0.08] bg-[#070709] py-4 text-slate-300 transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${compactDesktop ? 'w-64 lg:w-[72px]' : 'w-64'}`}
      >
        {/* Floating Desktop Expand/Collapse Toggle Button */}
        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={compactDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compactDesktop}
          title={compactDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3 top-5 z-50 hidden h-6 w-6 place-items-center rounded-full border border-white/15 bg-[#121216] text-slate-400 shadow-md transition hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50 lg:grid"
        >
          {compactDesktop ? <PanelLeftOpen size={12} /> : <PanelLeftClose size={12} />}
        </button>

        {/* Scrollable Inner Container */}
        <div
          onScroll={clearRailTooltip}
          className={`flex flex-1 flex-col overflow-y-auto overflow-x-hidden ${compactDesktop ? 'px-2.5' : 'px-3'}`}
        >
          {/* Top Brand + Quick Search / Compose Triggers */}
          <div className={`flex items-center gap-2 py-0.5 ${compactDesktop ? 'justify-center px-0' : 'justify-between px-1.5'}`}>
            <NavLink
              to="/"
              onClick={closeMenu}
              onMouseEnter={(e) => showRailTooltip('TeamFlow Overview', e.currentTarget)}
              onMouseLeave={clearRailTooltip}
              title={compactDesktop ? 'TeamFlow' : undefined}
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-indigo-300 shadow-[0_0_18px_-6px_rgba(99,102,241,0.55)]">
                <Workflow size={16} strokeWidth={2.2} />
              </span>
              {!compactDesktop && (
                <span className="text-base font-semibold tracking-[-.03em] text-[#F8FAFC]">TeamFlow</span>
              )}
            </NavLink>

            {!compactDesktop && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={openCommand}
                  aria-label="Quick command search"
                  title="Search (⌘K)"
                  className="grid h-7 w-7 place-items-center rounded-lg border border-white/[0.08] bg-[#0A0A0D] text-[#94A3B8] transition hover:border-white/[0.16] hover:text-[#F8FAFC]"
                >
                  <Search size={13} />
                </button>
                {hasPermission(profile, 'tasks.view') && (
                  <Link
                    to="/tasks"
                    onClick={closeMenu}
                    aria-label="Go to tasks"
                    title="Tasks"
                    className="grid h-7 w-7 place-items-center rounded-lg border border-white/[0.08] bg-[#0A0A0D] text-[#94A3B8] transition hover:border-white/[0.16] hover:text-[#F8FAFC]"
                  >
                    <SquarePen size={13} />
                  </Link>
                )}
                <button
                  aria-label="Close navigation"
                  className="rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-white/[0.06] hover:text-[#F8FAFC] lg:hidden"
                  onClick={closeMenu}
                >
                  <X size={17} />
                </button>
              </div>
            )}
          </div>

          {/* Sidebar Command Trigger */}
          {compactDesktop ? (
            <button
              type="button"
              onClick={openCommand}
              onMouseEnter={(e) => showRailTooltip('Quick search (⌘K)', e.currentTarget)}
              onMouseLeave={clearRailTooltip}
              aria-label="Quick search (⌘K)"
              title="Quick search (⌘K)"
              className="mx-auto mt-4 grid h-9 w-10 place-items-center rounded-xl border border-white/[0.08] bg-[#0A0A0D] text-[#94A3B8] transition hover:border-white/[0.16] hover:text-[#F8FAFC]"
            >
              <Search size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={openCommand}
              className="mt-4 flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#0A0A0D] px-3 py-2 text-xs text-[#94A3B8] transition hover:border-white/[0.16] hover:text-[#F8FAFC]"
            >
              <span className="flex items-center gap-2 truncate">
                <Search size={13} className="shrink-0 text-slate-500" />
                <span className="truncate">Quick jump...</span>
              </span>
              <kbd className="rounded border border-white/[0.1] bg-[#050507] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-400">
                ⌘K
              </kbd>
            </button>
          )}

          <nav
            data-obsidian="true"
            aria-label="Primary navigation"
            className={`sidebar-nav mt-5 flex-1 pb-4 ${compactDesktop ? 'space-y-3' : 'space-y-5'}`}
          >
            {navigationSections.map(({ label, links }, sectionIdx) => (
              <section key={label} aria-labelledby={compactDesktop ? undefined : `sidebar-section-${label.toLowerCase()}`}>
                {compactDesktop ? (
                  sectionIdx > 0 && <div aria-hidden="true" className="mx-3 my-2 border-t border-white/[0.06]" />
                ) : (
                  <h2
                    id={`sidebar-section-${label.toLowerCase()}`}
                    className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500"
                  >
                    {label}
                  </h2>
                )}

                <div className={compactDesktop ? 'flex flex-col items-center gap-1' : 'space-y-0.5'}>
                  {links.map(({ to, label: linkLabel, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === '/'}
                      onClick={() => {
                        clearRailTooltip()
                        closeMenu()
                      }}
                      onMouseEnter={(e) => showRailTooltip(linkLabel, e.currentTarget)}
                      onMouseLeave={clearRailTooltip}
                      title={compactDesktop ? linkLabel : undefined}
                      aria-label={compactDesktop ? linkLabel : undefined}
                      className={({ isActive }) =>
                        `group flex min-h-9 items-center rounded-lg border text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                          compactDesktop ? 'mx-auto h-10 w-10 justify-center px-0' : 'gap-2.5 px-2.5'
                        } ${
                          isActive
                            ? 'border-white/[0.12] bg-white/[0.07] text-[#F8FAFC] shadow-[0_0_24px_-10px_rgba(99,102,241,0.65)]'
                            : 'border-transparent text-[#94A3B8] hover:bg-white/[0.04] hover:text-[#F8FAFC]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            aria-hidden="true"
                            size={compactDesktop ? 17 : 15}
                            strokeWidth={1.9}
                            className={`shrink-0 transition-colors ${
                              isActive ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-200'
                            }`}
                          />
                          {!compactDesktop && (
                            <>
                              <span className="min-w-0 flex-1 truncate">{linkLabel}</span>
                              {isActive && (
                                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.9)]" />
                              )}
                            </>
                          )}
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              </section>
            ))}

            {/* Favorites / Active Projects Quick-Jump List */}
            {hasPermission(profile, 'projects.view') && favoriteProjects.length > 0 && (
              <section aria-labelledby={compactDesktop ? undefined : 'sidebar-section-favorites'}>
                {compactDesktop ? (
                  <>
                    <div aria-hidden="true" className="mx-3 my-2 border-t border-white/[0.06]" />
                    <div className="flex flex-col items-center gap-1.5 py-1">
                      {favoriteProjects.map((project) => {
                        const dotClass =
                          project.status === 'completed'
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                            : project.status === 'active'
                              ? 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.75)]'
                              : project.status === 'planning'
                                ? 'bg-amber-400'
                                : 'bg-slate-400'
                        return (
                          <Link
                            key={project.id}
                            to="/projects"
                            onClick={() => {
                              clearRailTooltip()
                              closeMenu()
                            }}
                            onMouseEnter={(e) => showRailTooltip(project.project_name, e.currentTarget)}
                            onMouseLeave={clearRailTooltip}
                            title={project.project_name}
                            aria-label={project.project_name}
                            className="grid h-8 w-8 place-items-center rounded-lg transition hover:bg-white/[0.05]"
                          >
                            <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                          </Link>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mb-1.5 flex items-center justify-between px-2.5">
                      <h2
                        id="sidebar-section-favorites"
                        className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500"
                      >
                        <Star size={10} className="text-amber-400/80" />
                        Active Projects
                      </h2>
                      <Link
                        to="/projects"
                        onClick={closeMenu}
                        className="text-[10px] font-medium text-slate-500 transition hover:text-[#F8FAFC]"
                      >
                        All
                      </Link>
                    </div>
                    <div className="space-y-0.5">
                      {favoriteProjects.map((project) => {
                        const dotClass =
                          project.status === 'completed'
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                            : project.status === 'active'
                              ? 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.75)]'
                              : project.status === 'planning'
                                ? 'bg-amber-400'
                                : 'bg-slate-400'
                        return (
                          <Link
                            key={project.id}
                            to="/projects"
                            onClick={closeMenu}
                            className="group flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[#94A3B8] transition hover:bg-white/[0.04] hover:text-[#F8FAFC]"
                          >
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
                            <span className="min-w-0 flex-1 truncate">{project.project_name}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </>
                )}
              </section>
            )}
          </nav>

          {/* Bottom Profile Card */}
          <div className="mt-auto space-y-2 border-t border-white/[0.08] pt-3.5">
            <NavLink
              to="/profile"
              onClick={() => {
                clearRailTooltip()
                closeMenu()
              }}
              onMouseEnter={(e) => showRailTooltip(`${profileName} · ${roleLabel}`, e.currentTarget)}
              onMouseLeave={clearRailTooltip}
              title={compactDesktop ? `${profileName} (${roleLabel})` : undefined}
              aria-label={`Profile settings for ${profile?.full_name ?? 'your account'}`}
              className={({ isActive }) =>
                `group flex items-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                  compactDesktop ? 'mx-auto h-10 w-10 justify-center p-0' : 'gap-2.5 p-2.5'
                } ${
                  isActive
                    ? 'border-white/[0.14] bg-[#0A0A0D]'
                    : 'border-white/[0.06] bg-[#0A0A0D]/80 hover:border-white/[0.14] hover:bg-[#0A0A0D]'
                }`
              }
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-indigo-400/30 bg-indigo-500/15 text-[11px] font-bold text-indigo-200">
                {initials}
              </span>
              {!compactDesktop && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-[#F8FAFC]">{profileName}</span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-[#94A3B8]">{roleLabel}</span>
                  </span>
                  <ChevronRight aria-hidden="true" size={14} className="shrink-0 text-slate-500 transition group-hover:text-slate-300" />
                </>
              )}
            </NavLink>
            <button
              onClick={async () => {
                clearRailTooltip()
                await signOut()
                navigate('/login')
              }}
              onMouseEnter={(e) => showRailTooltip('Sign out', e.currentTarget)}
              onMouseLeave={clearRailTooltip}
              title={compactDesktop ? 'Sign out' : undefined}
              aria-label="Sign out"
              className={`flex items-center rounded-lg text-xs font-medium text-[#94A3B8] transition-colors hover:bg-white/[0.04] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                compactDesktop ? 'mx-auto h-9 w-10 justify-center px-0' : 'min-h-9 w-full gap-2.5 px-2.5'
              }`}
            >
              <LogOut aria-hidden="true" size={15} />
              {!compactDesktop && <span>Sign out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Floating Desktop Icon-Rail Hover Tooltip (unclipped outside scroll box) */}
      {compactDesktop && sidebarTooltip && (
        <div
          role="tooltip"
          style={{ top: sidebarTooltip.top, left: sidebarTooltip.left }}
          className="pointer-events-none fixed z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#121216] px-2.5 py-1 text-xs font-medium text-[#F8FAFC] shadow-xl lg:block"
        >
          {sidebarTooltip.label}
        </div>
      )}

      {/* Main Workspace Shell */}
      <div
        data-obsidian-canvas="true"
        className={`workspace-shell min-h-screen min-w-0 overflow-x-clip bg-[#F8FAFC] transition-[padding-left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-[#050507] ${
          compactDesktop ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        {/* Translucent Obsidian Glass Top Header */}
        <header
          data-obsidian="true"
          className="app-header sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 text-slate-900 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#050507]/90 dark:text-white"
        >
          <div className="mx-auto flex h-16 max-w-[1520px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-7 xl:px-9">
            {/* Left: Mobile drawer trigger + Breadcrumb & Greeting */}
            <div className="flex min-w-0 items-center gap-3">
              <button
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-[#F1F5F9] text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/[0.16] dark:hover:text-white lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <Menu size={17} />
              </button>

              <div className="flex min-w-0 items-center gap-2">
                <div className="hidden items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 sm:flex">
                  <span className="font-medium text-slate-500">Workspace</span>
                  <span className="text-slate-400 dark:text-slate-500">/</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{currentRouteTitle}</span>
                </div>
                <span className="hidden h-3.5 w-px bg-[#E2E8F0] dark:bg-white/[0.08] md:block" aria-hidden="true" />
                <p className="truncate text-xs text-slate-600 dark:text-slate-400 md:block">
                  Welcome back, <span className="font-semibold text-slate-900 dark:text-white">{firstName}</span>
                </p>
              </div>
            </div>

            {/* Center: ⌘K Global Search Input Pill */}
            <button
              type="button"
              onClick={openCommand}
              aria-label="Open quick search command bar"
              className="hidden h-9 w-full max-w-xs items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F1F5F9] px-3 text-xs text-slate-600 transition hover:border-slate-300 hover:text-slate-900 active:scale-[0.98] motion-reduce:active:scale-100 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white md:flex lg:max-w-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search size={13} className="shrink-0 text-slate-500" />
                <span className="truncate">Search projects, tasks, or members...</span>
              </span>
              <kbd className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-white/[0.1] dark:bg-[#050507] dark:text-slate-400">
                ⌘K
              </kbd>
            </button>

            {/* Right: AI Guardrail Enforced Pill + White CTA + Utilities */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={openCommand}
                aria-label="Search workspace"
                className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-[#F1F5F9] text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/[0.16] dark:hover:text-white md:hidden"
              >
                <Search size={15} />
              </button>

              {/* Active AI Guardrail: Enforced Interactive Pill */}
              <div
                ref={guardrailContainerRef}
                onMouseEnter={() => setGuardrailHovered(true)}
                onMouseLeave={() => setGuardrailHovered(false)}
                className="relative hidden sm:block"
              >
                <button
                  type="button"
                  aria-expanded={guardrailPinned || guardrailHovered}
                  aria-haspopup="dialog"
                  onClick={() => setGuardrailPinned((prev) => !prev)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-700 transition hover:border-emerald-500/40 hover:bg-emerald-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 dark:text-emerald-300 dark:hover:border-emerald-400/40"
                >
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  </span>
                  <Sparkles size={11} />
                  <span>AI Guardrail: Enforced</span>
                </button>

                {(guardrailPinned || guardrailHovered) && (
                  <div
                    role="dialog"
                    aria-label="AI Guardrail scope summary"
                    className="absolute right-0 top-11 z-50 w-[320px] rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.18)] dark:border-white/[0.1] dark:bg-[#0A0A0D] dark:text-white dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-white/[0.08]">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                        {rolePolicy.badgeLabel}
                      </span>
                      <Link
                        to="/assistant"
                        onClick={() => setGuardrailPinned(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                      >
                        Open AI <ArrowRight size={11} />
                      </Link>
                    </div>
                    <p className="mt-2 text-[11.5px] leading-4 text-slate-500 dark:text-slate-400">{rolePolicy.scopeSummary}</p>
                    <ul className="mt-2.5 space-y-1.5 text-[11.5px]">
                      {rolePolicy.allowedData.slice(0, 2).map((item) => (
                        <li key={item} className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                          <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                      {rolePolicy.restrictedData.slice(0, 1).map((item) => (
                        <li key={item} className="flex items-start gap-1.5 text-slate-600 dark:text-slate-400">
                          <LockKeyhole size={12} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {normalizedRole === 'admin' && (
                <Link
                  to="/projects"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-semibold text-white shadow-[0_0_24px_-6px_rgba(15,23,42,0.25)] transition hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-[#050507] dark:shadow-[0_0_24px_-6px_rgba(255,255,255,0.4)] dark:hover:bg-[#E2E8F0]"
                >
                  <Plus size={14} strokeWidth={2.5} />
                  <span className="hidden sm:inline">New project</span>
                </Link>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
                aria-pressed={theme === 'dark'}
                title={`Subpage theme: ${theme} (click to switch)`}
                className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-[#F1F5F9] text-slate-600 transition hover:border-slate-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/[0.16] dark:hover:text-white"
              >
                {theme === 'light' ? <Moon aria-hidden="true" size={15} /> : <Sun aria-hidden="true" size={15} />}
              </button>

              <NotificationCenter />

              <div aria-hidden="true" className="mx-0.5 hidden h-6 w-px bg-[#E2E8F0] dark:bg-white/[0.08] sm:block" />

              <NavLink
                to="/profile"
                aria-label={`Open profile settings for ${profileName}`}
                className="group flex items-center gap-2 rounded-xl border border-transparent px-1.5 py-1 transition hover:border-slate-200 hover:bg-[#F1F5F9] dark:hover:border-white/[0.08] dark:hover:bg-white/[0.04]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-indigo-300/70 bg-indigo-50 text-[11px] font-bold text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200">
                  {initials}
                </span>
                <span className="hidden min-w-0 text-left xl:block">
                  <span className="block max-w-32 truncate text-xs font-semibold leading-4 text-slate-900 dark:text-white">
                    {profileName}
                  </span>
                  <span className="block truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">{roleLabel}</span>
                </span>
              </NavLink>
            </div>
          </div>
        </header>

        <main
          data-obsidian-canvas="true"
          className="app-content mx-auto max-w-[1520px] bg-[#F8FAFC] px-4 py-6 text-slate-900 sm:px-7 sm:py-7 xl:px-9 dark:bg-[#050507] dark:text-white"
        >
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Quick Command Bar Modal */}
      {commandOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick workspace navigation"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-20 backdrop-blur-sm"
          onMouseDown={(event) => event.target === event.currentTarget && setCommandOpen(false)}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-[#FFFFFF] text-slate-900 shadow-[0_24px_80px_-15px_rgba(0,0,0,0.18)] dark:border-white/[0.1] dark:bg-[#0A0A0D] dark:text-white dark:shadow-[0_24px_80px_-15px_rgba(0,0,0,0.9)]">
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.08]">
              <Search size={15} className="shrink-0 text-slate-500" />
              <input
                autoFocus
                type="text"
                value={commandQuery}
                onChange={(event) => setCommandQuery(event.target.value)}
                placeholder="Jump to projects, tasks, members, or AI assistant..."
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                aria-label="Close quick search"
                className="rounded-lg border border-slate-200 bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#050507] dark:text-slate-400 dark:hover:text-white"
              >
                ESC
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2">
              {filteredCommandItems.length ? (
                filteredCommandItems.map(({ to, label, category, icon: Icon }) => (
                  <button
                    key={to}
                    type="button"
                    onClick={() => {
                      setCommandOpen(false)
                      navigate(to)
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:hover:bg-white/[0.05]"
                  >
                    <span className="flex items-center gap-3 font-medium text-slate-900 dark:text-white">
                      <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] bg-[#050507] text-indigo-300">
                        <Icon size={14} />
                      </span>
                      {label}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      {category}
                      <ArrowRight size={12} />
                    </span>
                  </button>
                ))
              ) : (
                <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">No matching workspace views.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
