import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Clock3,
  FolderKanban,
  ListTodo,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorBanner, Loading, StatusPill } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { getRoleName, hasPermission } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { Profile, Project, ProjectStatus, Task } from '../types'

interface StatCardProps {
  title: string
  value: number
  note: string
  trend: string
  trendTone?: 'indigo' | 'emerald' | 'amber' | 'slate'
  icon: LucideIcon
  iconTone: string
  delayMs?: number
}

function AnimatedCounter({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(0)
  const settledRef = useRef(0)

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced || value === settledRef.current) {
      const raf = window.requestAnimationFrame(() => {
        settledRef.current = value
        setDisplayValue(value)
      })
      return () => window.cancelAnimationFrame(raf)
    }

    const start = settledRef.current
    const delta = value - start
    const durationMs = 520
    let startTime: number | null = null
    let rafId = 0

    const tick = (timestamp: number) => {
      if (startTime === null) startTime = timestamp
      const progress = Math.min(1, (timestamp - startTime) / durationMs)
      const eased = 1 - (1 - progress) ** 3
      setDisplayValue(Math.round(start + delta * eased))
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        settledRef.current = value
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [value])

  return <>{displayValue}</>
}

function StatCard({ title, value, note, trend, trendTone = 'slate', icon: Icon, iconTone, delayMs = 0 }: StatCardProps) {
  const trendStyles: Record<NonNullable<StatCardProps['trendTone']>, string> = {
    indigo: 'border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200',
    emerald: 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-200',
    amber: 'border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-200',
    slate: 'border-slate-200/80 bg-slate-100/80 text-slate-600 dark:border-slate-700 dark:bg-[#222f40] dark:text-slate-300',
  }

  return (
    <div className="teamflow-fade-rise min-w-0" style={{ animationDelay: `${delayMs}ms` }}>
      <div className="h-full min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md motion-reduce:hover:translate-y-0 dark:border-slate-700 dark:bg-[#182230] dark:hover:border-indigo-500/40">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-tight text-slate-500 dark:text-slate-400">{title}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-[#172b43] dark:text-slate-100">
              <AnimatedCounter value={value} />
            </p>
          </div>
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTone}`}>
            <Icon size={19} strokeWidth={2} />
          </span>
        </div>
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-700/70">
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{note}</p>
          <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${trendStyles[trendTone]}`}>
            {trend}
          </span>
        </div>
      </div>
    </div>
  )
}

function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const config: Record<ProjectStatus, { label: string; className: string }> = {
    planning: {
      label: 'Planning',
      className: 'border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200',
    },
    active: {
      label: 'In Progress',
      className: 'border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-200',
    },
    completed: {
      label: 'Completed',
      className: 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-200',
    },
    on_hold: {
      label: 'On Hold',
      className: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
  }
  const { label, className } = config[status] ?? config.planning
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${className}`}>
      {label}
    </span>
  )
}

function getInitials(name: string | null | undefined, fallback = 'U') {
  if (!name?.trim()) return fallback
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function formatRelativeTime(isoDate: string, nowMs: number) {
  const timestamp = new Date(isoDate).getTime()
  if (Number.isNaN(timestamp)) return 'Recently'
  const diffMs = nowMs - timestamp
  if (diffMs < 60_000) return 'Just now'
  const diffMinutes = Math.floor(diffMs / 60_000)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return new Date(isoDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function DashboardPage() {
  const { profile } = useAuth()
  const [nowMs] = useState(() => Date.now())
  const [today] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [memberships, setMemberships] = useState<{ project_id: string; user_id: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [barsReady, setBarsReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (loading) return
    const timer = window.setTimeout(() => setBarsReady(true), 40)
    return () => window.clearTimeout(timer)
  }, [loading])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      const [projectResult, taskResult, userResult, memberResult] = await Promise.all([
        supabase
          .from('projects')
          .select('*, manager:profiles!projects_manager_id_fkey(id, full_name, email)')
          .order('created_at', { ascending: false }),
        supabase
          .from('tasks')
          .select('*, project:projects(id, project_name), assignee:profiles!tasks_assigned_to_fkey(id, full_name)')
          .order('updated_at', { ascending: false }),
        profile?.role === 'admin'
          ? supabase.from('profiles').select('*').order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        profile?.role === 'manager'
          ? supabase.from('project_members').select('project_id, user_id')
          : Promise.resolve({ data: [], error: null }),
      ])
      if (!active) return
      const firstError = projectResult.error || taskResult.error || userResult.error || memberResult.error
      if (firstError) setError(firstError.message)
      setProjects((projectResult.data ?? []) as Project[])
      setTasks((taskResult.data ?? []) as Task[])
      setUsers((userResult.data ?? []) as Profile[])
      setMemberships(memberResult.data ?? [])
      setLoading(false)
    }
    load().catch((loadError: Error) => {
      if (active) {
        setError(loadError.message)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [profile?.role])

  const myProjects = useMemo(
    () => (profile?.role === 'manager' ? projects.filter((project) => project.manager_id === profile.id) : projects),
    [projects, profile],
  )
  const currentTasks = useMemo(
    () =>
      profile?.role === 'developer'
        ? tasks.filter(
            (task) =>
              task.assigned_to === profile.id || (profile.custom_role_id && task.assigned_role_id === profile.custom_role_id),
          )
        : profile?.role === 'manager'
          ? tasks.filter((task) => myProjects.some((project) => project.id === task.project_id))
          : tasks,
    [tasks, profile, myProjects],
  )
  const pending = currentTasks.filter((task) => task.status === 'todo').length
  const inProgress = currentTasks.filter((task) => task.status === 'in_progress').length
  const completed = currentTasks.filter((task) => task.status === 'completed').length
  const upcomingTasks = currentTasks
    .filter((task) => task.due_date && task.due_date >= today && task.status !== 'completed')
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
  const upcoming = upcomingTasks.slice(0, 5)
  const assignedDevelopers = new Set(
    memberships
      .filter((member) => myProjects.some((project) => project.id === member.project_id) && member.user_id !== profile?.id)
      .map((member) => member.user_id),
  ).size

  const recentMembersCount = useMemo(() => {
    const sevenDaysAgo = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString()
    return users.filter((member) => member.created_at >= sevenDaysAgo).length
  }, [users, nowMs])

  const roleCounts = useMemo(
    () => ({
      admin: users.filter((member) => member.role === 'admin').length,
      manager: users.filter((member) => member.role === 'manager').length,
      developer: users.filter((member) => member.role === 'developer').length,
    }),
    [users],
  )

  if (loading) return <Loading />

  const greeting =
    profile?.role === 'admin'
      ? 'Here’s what’s happening across your workspace.'
      : profile?.role === 'manager'
        ? 'Keep your projects moving forward.'
        : 'Here’s what’s on your plate today.'

  const roleDisplayName = getRoleName(profile) || 'Member'
  const completionRate = currentTasks.length ? Math.round((completed / currentTasks.length) * 100) : 0
  const activeProjectsCount = projects.filter((project) => project.status === 'active').length
  const completedProjectsCount = projects.filter((project) => project.status === 'completed').length

  return (
    <div className="space-y-6">
      {/* Top Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-[#172b43] dark:text-slate-100">
              Good morning, {profile?.full_name?.split(' ')[0] ?? 'there'}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200">
              <ShieldCheck size={12} />
              {roleDisplayName}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{greeting}</p>
        </div>

        {profile?.role === 'admin' && (
          <Link
            to="/projects"
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#172b43] hover:shadow-md active:scale-[0.98] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 sm:self-auto dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Plus size={16} strokeWidth={2.4} />
            New project
          </Link>
        )}
      </div>

      {error && <ErrorBanner message={`Some workspace data could not be loaded: ${error}`} />}

      {/* 6 KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {profile?.role === 'admin' && (
          <>
            <StatCard
              delayMs={0}
              title="Total users"
              value={users.length}
              note="Registered workspace members"
              trend={recentMembersCount > 0 ? `+${recentMembersCount} this week` : 'Active team'}
              trendTone="indigo"
              icon={Users}
              iconTone="bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
            />
            <StatCard
              delayMs={50}
              title="Total projects"
              value={projects.length}
              note="Across all teams"
              trend={projects.length ? 'On track' : 'Ready'}
              trendTone="slate"
              icon={FolderKanban}
              iconTone="bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300"
            />
            <StatCard
              delayMs={100}
              title="Active projects"
              value={activeProjectsCount}
              note="Currently in progress"
              trend={activeProjectsCount > 0 ? 'In flight' : 'No blockers'}
              trendTone="amber"
              icon={Activity}
              iconTone="bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
            />
            <StatCard
              delayMs={150}
              title="Completed projects"
              value={completedProjectsCount}
              note="Successfully delivered"
              trend={projects.length ? `${Math.round((completedProjectsCount / projects.length) * 100)}% shipped` : '0% shipped'}
              trendTone="emerald"
              icon={CheckCircle2}
              iconTone="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"
            />
            <StatCard
              delayMs={200}
              title="Total tasks"
              value={currentTasks.length}
              note={`${completed} completed`}
              trend={`${completionRate}% done`}
              trendTone="indigo"
              icon={ListTodo}
              iconTone="bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300"
            />
            <StatCard
              delayMs={250}
              title="Pending tasks"
              value={pending}
              note={`${inProgress} currently in progress`}
              trend={inProgress > 0 ? `${inProgress} active` : 'Queue clear'}
              trendTone="amber"
              icon={Clock}
              iconTone="bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
            />
          </>
        )}

        {profile?.role === 'manager' && (
          <>
            <StatCard
              delayMs={0}
              title="My projects"
              value={myProjects.length}
              note="Projects you manage"
              trend="On track"
              trendTone="indigo"
              icon={FolderKanban}
              iconTone="bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
            />
            <StatCard
              delayMs={50}
              title="Assigned developers"
              value={assignedDevelopers}
              note="Developers on your teams"
              trend="Active roster"
              trendTone="emerald"
              icon={Users}
              iconTone="bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300"
            />
            <StatCard
              delayMs={100}
              title="Total tasks"
              value={currentTasks.length}
              note="Across your projects"
              trend={`${completionRate}% done`}
              trendTone="indigo"
              icon={ListTodo}
              iconTone="bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300"
            />
            <StatCard
              delayMs={150}
              title="Pending"
              value={pending}
              note="Tasks not yet started"
              trend={pending > 0 ? 'Needs triage' : 'All started'}
              trendTone="amber"
              icon={Clock}
              iconTone="bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
            />
            <StatCard
              delayMs={200}
              title="In progress"
              value={inProgress}
              note={`${pending} tasks not started`}
              trend="In flight"
              trendTone="indigo"
              icon={Activity}
              iconTone="bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300"
            />
            <StatCard
              delayMs={250}
              title="Completed"
              value={completed}
              note="Tasks finished by your team"
              trend="Shipped"
              trendTone="emerald"
              icon={CheckCircle2}
              iconTone="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"
            />
          </>
        )}

        {profile?.role === 'developer' && (
          <>
            <StatCard
              delayMs={0}
              title={profile?.custom_role_id ? 'My role tasks' : 'Assigned to me'}
              value={currentTasks.length}
              note="Tasks across your projects"
              trend={`${completionRate}% done`}
              trendTone="indigo"
              icon={ListTodo}
              iconTone="bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
            />
            <StatCard
              delayMs={50}
              title="To do"
              value={pending}
              note="Ready when you are"
              trend="Queued"
              trendTone="slate"
              icon={FolderKanban}
              iconTone="bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300"
            />
            <StatCard
              delayMs={100}
              title="In progress"
              value={inProgress}
              note="Keep up the momentum"
              trend="Active"
              trendTone="amber"
              icon={Activity}
              iconTone="bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
            />
            <StatCard
              delayMs={150}
              title="Completed"
              value={completed}
              note="Tasks you’ve wrapped up"
              trend="Done"
              trendTone="emerald"
              icon={CheckCircle2}
              iconTone="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"
            />
            <StatCard
              delayMs={200}
              title="Upcoming deadlines"
              value={upcomingTasks.length}
              note="Tasks due in the future"
              trend={upcomingTasks.length > 0 ? 'Scheduled' : 'Clear'}
              trendTone="amber"
              icon={Clock}
              iconTone="bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
            />
          </>
        )}
      </div>

      {/* Main Content Grid: Project Progress + Recent Activity / Upcoming Deadlines */}
      <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
        {/* Project Progress / Recent Task Updates */}
        <section
          className="teamflow-fade-rise rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-700 dark:bg-[#182230]"
          style={{ animationDelay: '180ms' }}
        >
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#172b43] dark:text-slate-100">
                {profile?.role === 'developer' ? 'Recent task updates' : 'Project progress'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {profile?.role === 'developer' ? 'Your latest assigned work' : 'A snapshot of your active projects'}
              </p>
            </div>
            <Link
              to={profile?.role === 'developer' ? '/tasks' : '/projects'}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 active:scale-[0.98] motion-reduce:active:scale-100 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
            >
              View all <ArrowRight size={14} />
            </Link>
          </div>

          {profile?.role === 'developer' ? (
            <div className="space-y-3">
              {currentTasks.slice(0, 5).map((task) => (
                <Link
                  key={task.id}
                  to="/tasks"
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-white p-4 transition hover:border-indigo-200/80 hover:bg-slate-50/80 active:scale-[0.99] dark:border-slate-700 dark:bg-[#1b2635]/60 dark:hover:bg-[#202d42]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{task.title}</p>
                    <p className="mt-1 truncate text-xs text-muted">
                      {task.project?.project_name ?? 'Project'}
                      {task.due_date ? ` · Due ${new Date(`${task.due_date}T00:00:00`).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <StatusPill status={task.status} />
                </Link>
              ))}
              {currentTasks.length === 0 && (
                <EmptyState title="No tasks assigned yet" description="When a task is assigned to you, it will show up here." />
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {myProjects.slice(0, 5).map((project) => {
                const projectTasks = tasks.filter((task) => task.project_id === project.id)
                const done = projectTasks.filter((task) => task.status === 'completed').length
                const percent = projectTasks.length ? Math.round((done / projectTasks.length) * 100) : 0

                const memberNames = Array.from(
                  new Set([
                    ...(project.manager?.full_name ? [project.manager.full_name] : []),
                    ...projectTasks.map((task) => task.assignee?.full_name).filter((name): name is string => Boolean(name)),
                  ]),
                )

                return (
                  <Link
                    key={project.id}
                    to="/projects"
                    className="group block rounded-xl border border-slate-100 bg-white p-4 transition hover:border-indigo-200/80 hover:bg-slate-50/80 dark:border-slate-700/80 dark:bg-[#1b2635]/50 dark:hover:bg-[#202d42]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#172b43] transition group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-300">
                          {project.project_name}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                          {memberNames.length > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="flex -space-x-1.5">
                                {memberNames.slice(0, 3).map((name) => (
                                  <span
                                    key={name}
                                    title={name}
                                    className="grid h-5 w-5 place-items-center rounded-full border border-white bg-indigo-100 text-[8.5px] font-bold text-indigo-800 dark:border-[#182230] dark:bg-indigo-950 dark:text-indigo-200"
                                  >
                                    {getInitials(name)}
                                  </span>
                                ))}
                              </span>
                              <span>
                                {memberNames.length} {memberNames.length === 1 ? 'member' : 'members'}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                      <ProjectStatusBadge status={project.status} />
                    </div>

                    <div className="mt-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          {done} of {projectTasks.length} tasks completed
                        </span>
                        <span className="font-semibold tabular-nums text-[#172b43] dark:text-slate-200">
                          <AnimatedCounter value={percent} />%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700/60">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ease-out motion-reduce:transition-none ${
                            percent === 100
                              ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
                              : 'bg-gradient-to-r from-indigo-600 to-blue-600'
                          }`}
                          style={{ width: `${barsReady ? percent : 0}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                )
              })}
              {myProjects.length === 0 && (
                <EmptyState title="No projects yet" description="Your projects will appear here as soon as they're set up." />
              )}
            </div>
          )}
        </section>

        {/* Recent Activity Timeline / Upcoming Deadlines */}
        <section
          className="teamflow-fade-rise rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-700 dark:bg-[#182230]"
          style={{ animationDelay: '240ms' }}
        >
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#172b43] dark:text-slate-100">
                {profile?.role === 'admin' ? 'Recent activity' : 'Upcoming deadlines'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {profile?.role === 'admin' ? 'Latest task updates across the workspace' : 'The next due dates on your list'}
              </p>
            </div>
            {profile?.role === 'admin' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/70 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Live
              </span>
            )}
          </div>

          {profile?.role === 'admin' ? (
            currentTasks.length ? (
              <div className="relative space-y-5 pl-1">
                <div
                  aria-hidden="true"
                  className="absolute bottom-4 left-[19px] top-4 w-px bg-slate-200 dark:bg-slate-700"
                />
                {currentTasks.slice(0, 5).map((task, index) => {
                  const assigneeName = task.assignee?.full_name ?? 'Unassigned'
                  const avatarInitials = task.assignee?.full_name ? getInitials(task.assignee.full_name) : 'U'
                  return (
                    <div
                      key={task.id}
                      className="teamflow-slide-in-right relative flex items-start gap-3.5"
                      style={{ animationDelay: `${260 + index * 55}ms` }}
                    >
                      <span
                        title={assigneeName}
                        className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[10px] font-bold shadow-xs ${
                          task.assignee?.full_name
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                            : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-[#222f40] dark:text-slate-300'
                        }`}
                      >
                        {avatarInitials}
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-[#172b43] dark:text-slate-100">{task.title}</p>
                          <span className="shrink-0 text-[11px] font-medium text-slate-400 dark:text-slate-400">
                            {formatRelativeTime(task.updated_at, nowMs)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {assigneeName} · {task.project?.project_name ?? 'Project'}
                          </p>
                          <StatusPill status={task.status} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <EmptyState title="No activity yet" description="Task updates will appear here in real time." />
            )
          ) : upcoming.length ? (
            <div className="space-y-3">
              {upcoming.map((task, index) => (
                <div
                  key={task.id}
                  className="teamflow-slide-in-right flex items-center gap-3.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-slate-200 dark:border-slate-700 dark:bg-[#1b2635]"
                  style={{ animationDelay: `${260 + index * 55}ms` }}
                >
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200/80 bg-white text-indigo-600 shadow-xs dark:border-slate-700 dark:bg-[#202d42] dark:text-indigo-300">
                    <Clock3 size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{task.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">{task.project?.project_name ?? 'Project'}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                    {new Date(`${task.due_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="All caught up" description="There are no upcoming task deadlines right now." />
          )}
        </section>
      </div>

      {/* Role & Workspace Quick-Summary Widget (Bottom Row) */}
      <section
        className="teamflow-fade-rise rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:px-6 dark:border-slate-700 dark:bg-[#182230]"
        style={{ animationDelay: '300ms' }}
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
              <ShieldCheck size={19} />
            </span>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#172b43] dark:text-slate-100">
                Role & Workspace Quick-Summary
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {profile?.role === 'admin'
                  ? 'Active role distribution across your workspace members.'
                  : `Signed in as ${roleDisplayName} with role-scoped workspace access.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {profile?.role === 'admin' ? (
              <>
                <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#202d42] dark:text-slate-200">
                  <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
                  Admin
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#172b43] shadow-2xs dark:bg-[#182230] dark:text-slate-100">
                    {roleCounts.admin}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#202d42] dark:text-slate-200">
                  <SlidersHorizontal size={13} className="text-indigo-600 dark:text-indigo-300" />
                  Project Manager
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#172b43] shadow-2xs dark:bg-[#182230] dark:text-slate-100">
                    {roleCounts.manager}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#202d42] dark:text-slate-200">
                  <Users size={13} className="text-blue-600 dark:text-blue-300" />
                  Developer
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#172b43] shadow-2xs dark:bg-[#182230] dark:text-slate-100">
                    {roleCounts.developer}
                  </span>
                </span>
                <Link
                  to="/roles"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/80 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100/80 active:scale-[0.98] motion-reduce:active:scale-100 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-950"
                >
                  Manage permissions <ArrowRight size={13} />
                </Link>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/80 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200">
                  Active role: {roleDisplayName}
                </span>
                <Link
                  to={hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view') ? '/workload' : '/profile'}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] motion-reduce:active:scale-100 dark:border-slate-700 dark:bg-[#202d42] dark:text-slate-200"
                >
                  {hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view')
                    ? 'View team workload'
                    : 'View profile & permissions'}{' '}
                  <ArrowRight size={13} />
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
