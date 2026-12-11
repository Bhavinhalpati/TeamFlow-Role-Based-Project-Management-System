import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  Clock3,
  FolderKanban,
  Inbox,
  ListTodo,
  LoaderCircle,
  LockKeyhole,
  Plus,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { getAiRolePolicySummary } from '../lib/aiGuardrails'
import { getRoleName, hasPermission, normalizeRole } from '../lib/permissions'
import {
  fetchSupabaseAuditEvents,
  readSecurityAuditEvents,
  subscribeSecurityAuditEvents,
  type SecurityAuditEvent,
} from '../lib/securityAudit'
import { supabase } from '../lib/supabase'
import type { CustomRole, Profile, Project, ProjectStatus, Task } from '../types'

interface TelemetryMetric {
  title: string
  value: number
  suffix?: string
  note: string
  trend: string
  dotClass: string
  trendToneClass: string
  icon: LucideIcon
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

function ObsidianStatusBadge({ status }: { status: ProjectStatus | string }) {
  const config: Record<string, { label: string; className: string }> = {
    planning: {
      label: 'Planning',
      className: 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-300',
    },
    active: {
      label: 'In Progress',
      className: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300',
    },
    completed: {
      label: 'Completed',
      className: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    on_hold: {
      label: 'On Hold',
      className: 'border-slate-200 dark:border-white/15 bg-[#F1F5F9] dark:bg-white/[0.05] text-slate-600 dark:text-slate-300',
    },
    todo: {
      label: 'To Do',
      className: 'border-slate-200 dark:border-white/15 bg-[#F1F5F9] dark:bg-white/[0.05] text-slate-600 dark:text-slate-300',
    },
    in_progress: {
      label: 'In Progress',
      className: 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-300',
    },
    review: {
      label: 'Review',
      className: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300',
    },
  }
  const resolved = config[status] ?? {
    label: status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
    className: 'border-slate-200 dark:border-white/15 bg-[#F1F5F9] dark:bg-white/[0.05] text-slate-600 dark:text-slate-300',
  }
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${resolved.className}`}>
      {resolved.label}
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

const SPRINT_COLUMNS = ['Sprint 01', 'Sprint 02', 'Sprint 03', 'Release'] as const

const MILESTONE_STAGES = [
  { key: 'planning', label: 'Planning' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'review', label: 'Review' },
  { key: 'completed', label: 'Completed' },
] as const

function getMilestoneStageIndex(status: ProjectStatus, percent: number) {
  if (status === 'completed' || percent >= 100) return 3
  if (percent >= 70) return 2
  if (status === 'active' || percent > 0) return 1
  return 0
}

const INSIGHTS_TABS = [
  { id: 'overview', label: 'Velocity Overview', icon: BarChart3 },
  { id: 'roles', label: 'Active Roles', icon: Users },
  { id: 'guardrails', label: 'Guardrail Metrics', icon: ShieldCheck },
  { id: 'audit', label: 'Audit Stream', icon: Activity },
] as const

type InsightsTabId = (typeof INSIGHTS_TABS)[number]['id']
type InsightsWindowId = '14d' | '30d' | '90d'

const INSIGHTS_WINDOWS: { id: InsightsWindowId; label: string; days: number }[] = [
  { id: '14d', label: 'Last 14 days', days: 14 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
]

function normalizeRoleBucket(roleName: string | null | undefined): 'admin' | 'manager' | 'developer' | null {
  const value = (roleName ?? '').trim().toLowerCase()
  if (value === 'admin' || value === 'administrator') return 'admin'
  if (value === 'manager' || value === 'project manager') return 'manager'
  if (value === 'developer' || value === 'teammate') return 'developer'
  return null
}

function mergeAuditEvents(localEvents: SecurityAuditEvent[], remoteEvents: SecurityAuditEvent[]): SecurityAuditEvent[] {
  const byId = new Map<string, SecurityAuditEvent>()
  for (const item of [...localEvents, ...remoteEvents]) {
    if (!byId.has(item.id)) byId.set(item.id, item)
  }
  return Array.from(byId.values()).sort((a, b) => b.created_at.localeCompare(a.created_at))
}

function formatTaskDueDate(value: string) {
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function DashboardPage() {
  const { profile } = useAuth()
  const normalizedRole = normalizeRole(profile?.role)
  const navigate = useNavigate()
  const [nowMs] = useState(() => Date.now())
  const [today] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([])
  const [auditEvents, setAuditEvents] = useState<SecurityAuditEvent[]>(() => readSecurityAuditEvents())
  const [memberships, setMemberships] = useState<{ project_id: string; user_id: string }[]>([])
  const [insightsTab, setInsightsTab] = useState<InsightsTabId>('overview')
  const [insightsWindow, setInsightsWindow] = useState<InsightsWindowId>('14d')
  const [hoveredVelocityIdx, setHoveredVelocityIdx] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [barsReady, setBarsReady] = useState(false)
  const [error, setError] = useState('')
  const rolePolicy = useMemo(() => getAiRolePolicySummary(profile), [profile])

  useEffect(() => {
    if (loading) return
    const timer = window.setTimeout(() => setBarsReady(true), 40)
    return () => window.clearTimeout(timer)
  }, [loading])

  useEffect(() => {
    let active = true
    const syncAudit = () => {
      const local = readSecurityAuditEvents()
      setAuditEvents((prev) => mergeAuditEvents(local, prev))
    }
    const unsubscribe = subscribeSecurityAuditEvents(syncAudit)
    void fetchSupabaseAuditEvents().then((remote) => {
      if (!active || remote.length === 0) return
      setAuditEvents((prev) => mergeAuditEvents(readSecurityAuditEvents(), mergeAuditEvents(prev, remote)))
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      const [projectResult, taskResult, userResult, roleResult, memberResult] = await Promise.all([
        supabase
          .from('projects')
          .select('*, manager:profiles!projects_manager_id_fkey(id, full_name, email)')
          .order('created_at', { ascending: false }),
        supabase
          .from('tasks')
          .select('*, project:projects(id, project_name), assignee:profiles!tasks_assigned_to_fkey(id, full_name)')
          .order('updated_at', { ascending: false }),
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('custom_roles').select('*').order('name'),
        normalizedRole === 'manager'
          ? supabase.from('project_members').select('project_id, user_id')
          : Promise.resolve({ data: [], error: null }),
      ])
      if (!active) return
      const firstError = projectResult.error || taskResult.error || memberResult.error
      if (firstError) setError(firstError.message)
      setProjects((projectResult.data ?? []) as Project[])
      setTasks((taskResult.data ?? []) as Task[])
      if (!userResult.error) setUsers((userResult.data ?? []) as Profile[])
      if (!roleResult.error) setCustomRoles((roleResult.data ?? []) as CustomRole[])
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
  }, [normalizedRole, profile?.id])

  const myProjects = useMemo(
    () => (normalizedRole === 'manager' ? projects.filter((project) => project.manager_id === profile?.id) : projects),
    [projects, normalizedRole, profile?.id],
  )
  const currentTasks = useMemo(
    () =>
      normalizedRole === 'developer'
        ? tasks.filter(
            (task) =>
              task.assigned_to === profile?.id || (profile?.custom_role_id && task.assigned_role_id === profile.custom_role_id),
          )
        : normalizedRole === 'manager'
          ? tasks.filter((task) => myProjects.some((project) => project.id === task.project_id))
          : tasks,
    [tasks, normalizedRole, profile, myProjects],
  )

  const timelineProjects = useMemo(() => {
    if (normalizedRole === 'developer') {
      const assignedIds = new Set(currentTasks.map((task) => task.project_id))
      const matched = projects.filter((project) => assignedIds.has(project.id))
      return (matched.length ? matched : projects).slice(0, 6)
    }
    return myProjects.slice(0, 6)
  }, [normalizedRole, projects, myProjects, currentTasks])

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
      admin: users.filter((member) => normalizeRole(member.role) === 'admin').length,
      manager: users.filter((member) => normalizeRole(member.role) === 'manager').length,
      developer: users.filter((member) => normalizeRole(member.role) === 'developer').length,
    }),
    [users],
  )

  const insightsData = useMemo(() => {
    const windowDays = INSIGHTS_WINDOWS.find((item) => item.id === insightsWindow)?.days ?? 14
    const windowMs = windowDays * 24 * 60 * 60 * 1000
    const windowStartMs = nowMs - windowMs
    const cutoffIso = new Date(windowStartMs).toISOString()

    const windowTasks = currentTasks.filter((task) => {
      const ts = task.updated_at || task.created_at
      return ts >= cutoffIso
    })
    const completedInWindow = windowTasks.filter((task) => task.status === 'completed').length
    const windowCompletionPct = windowTasks.length ? Math.round((completedInWindow / windowTasks.length) * 100) : 0

    const windowAuditEvents = auditEvents.filter((event) => event.created_at >= cutoffIso)
    const windowBlockedEvents = windowAuditEvents.filter((event) => event.category === 'guardrail_block')

    // 14 dynamic velocity buckets computed from real task activity timestamps across the chosen window
    const bucketCount = 14
    const bucketSpanMs = windowMs / bucketCount
    const rawBuckets = Array.from({ length: bucketCount }, (_, index) => {
      const bucketStart = windowStartMs + index * bucketSpanMs
      const bucketEnd = index === bucketCount - 1 ? nowMs + 60_000 : windowStartMs + (index + 1) * bucketSpanMs
      const labelDate = new Date(bucketStart)
      const label = labelDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      const bucketTasks = currentTasks.filter((task) => {
        const ts = new Date(task.updated_at || task.created_at).getTime()
        return !Number.isNaN(ts) && ts >= bucketStart && ts < bucketEnd
      })
      const completedCount = bucketTasks.filter((task) => task.status === 'completed').length
      return {
        label,
        totalCount: bucketTasks.length,
        completedCount,
      }
    })
    const maxBucket = Math.max(1, ...rawBuckets.map((b) => b.totalCount))
    const bars = rawBuckets.map((bucket) => ({
      ...bucket,
      heightPct: bucket.totalCount === 0 ? 6 : Math.max(14, Math.round((bucket.totalCount / maxBucket) * 100)),
    }))

    // Role breakdown strictly across the 3 real workspace roles
    const userRoleById = new Map<string, 'admin' | 'manager' | 'developer'>()
    for (const member of users) {
      userRoleById.set(member.id, normalizeRole(member.role))
    }

    const roleMeta: { key: 'admin' | 'manager' | 'developer'; role: string; scope: string }[] = [
      {
        key: 'admin',
        role: 'Administrator',
        scope: 'Full RBAC matrix, team management, all projects & audit stream',
      },
      {
        key: 'manager',
        role: 'Project Manager',
        scope: 'Managed projects, sprint assignments, calendar & team workload',
      },
      {
        key: 'developer',
        role: 'Developer',
        scope: 'Assigned sprint tasks, team chat, calendar & scoped AI assistant',
      },
    ]

    const effectiveUsers = users.length > 0 ? users : profile ? [profile] : []
    const breakdown = roleMeta.map(({ key, role, scope }) => {
      const memberCount = effectiveUsers.filter((member) => normalizeRole(member.role) === key).length
      const roleTaskCount = windowTasks.filter((task) => {
        if (!task.assigned_to) return false
        const mappedRole = userRoleById.get(task.assigned_to) ?? (profile?.id === task.assigned_to ? normalizedRole : null)
        return mappedRole === key
      }).length
      const roleBlockCount = windowBlockedEvents.filter((event) => normalizeRoleBucket(event.actor_role) === key).length
      return {
        key,
        role,
        scope,
        members: memberCount,
        tasks: roleTaskCount,
        blocks: roleBlockCount,
      }
    })

    return {
      activeRolesCount: 3 + customRoles.length,
      customRolesCount: customRoles.length,
      completedInWindow,
      windowCompletionPct,
      windowBlockedEvents,
      windowAuditEvents,
      bars,
      breakdown,
    }
  }, [insightsWindow, nowMs, currentTasks, auditEvents, users, profile, normalizedRole, customRoles.length])

  if (loading) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-4 text-sm font-medium text-slate-500 dark:text-slate-400">
        <span className="grid h-12 w-12 place-items-center rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0D]">
          <LoaderCircle className="animate-spin text-indigo-400" size={22} />
        </span>
        <span>Loading obsidian telemetry…</span>
      </div>
    )
  }

  const greeting =
    normalizedRole === 'admin'
      ? 'Real-time workspace telemetry, active sprint tracks, and role-governed AI visibility.'
      : normalizedRole === 'manager'
        ? 'Managed sprint timelines, team bandwidth, and live delivery status.'
        : 'Assigned sprint tracks, active deliverables, and upcoming deadlines.'

  const roleDisplayName = getRoleName(profile) || 'Member'
  const completionRate = currentTasks.length ? Math.round((completed / currentTasks.length) * 100) : 0
  const activeProjectsCount = projects.filter((project) => project.status === 'active').length
  const completedProjectsCount = projects.filter((project) => project.status === 'completed').length
  const shippedProjectRate = projects.length ? Math.round((completedProjectsCount / projects.length) * 100) : 0

  const telemetryMetrics: TelemetryMetric[] =
    normalizedRole === 'admin'
      ? [
          {
            title: 'Total Users',
            value: users.length,
            note: 'Workspace roster',
            trend: recentMembersCount > 0 ? `+${recentMembersCount} this week` : 'Active team',
            dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]',
            trendToneClass: 'text-indigo-700 dark:text-indigo-300',
            icon: Users,
          },
          {
            title: 'Total Projects',
            value: projects.length,
            note: 'Tracked initiatives',
            trend: projects.length ? 'On track' : 'Ready',
            dotClass: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]',
            trendToneClass: 'text-sky-700 dark:text-sky-300',
            icon: FolderKanban,
          },
          {
            title: 'Active Projects',
            value: activeProjectsCount,
            note: 'Currently running',
            trend: activeProjectsCount > 0 ? 'In flight' : 'No blockers',
            dotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]',
            trendToneClass: 'text-amber-700 dark:text-amber-300',
            icon: Activity,
          },
          {
            title: 'Completed',
            value: completedProjectsCount,
            note: 'Shipped milestones',
            trend: `${shippedProjectRate}% shipped`,
            dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
            trendToneClass: 'text-emerald-700 dark:text-emerald-300',
            icon: CheckCircle2,
          },
          {
            title: 'Total Tasks',
            value: currentTasks.length,
            note: `${completed} completed`,
            trend: `${completionRate}% done`,
            dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]',
            trendToneClass: 'text-indigo-700 dark:text-indigo-300',
            icon: ListTodo,
          },
          {
            title: 'Pending Tasks',
            value: pending,
            note: `${inProgress} in progress`,
            trend: inProgress > 0 ? `${inProgress} active` : 'Queue clear',
            dotClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.85)]',
            trendToneClass: 'text-rose-700 dark:text-rose-300',
            icon: Clock,
          },
        ]
      : normalizedRole === 'manager'
        ? [
            {
              title: 'My Projects',
              value: myProjects.length,
              note: 'Managed tracks',
              trend: 'On track',
              dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]',
              trendToneClass: 'text-indigo-700 dark:text-indigo-300',
              icon: FolderKanban,
            },
            {
              title: 'Assigned Devs',
              value: assignedDevelopers,
              note: 'Active engineers',
              trend: 'Roster synced',
              dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
              trendToneClass: 'text-emerald-700 dark:text-emerald-300',
              icon: Users,
            },
            {
              title: 'Total Tasks',
              value: currentTasks.length,
              note: 'Managed sprint scope',
              trend: `${completionRate}% done`,
              dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]',
              trendToneClass: 'text-indigo-700 dark:text-indigo-300',
              icon: ListTodo,
            },
            {
              title: 'Pending',
              value: pending,
              note: 'Not started yet',
              trend: pending > 0 ? 'Needs triage' : 'Queue clear',
              dotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]',
              trendToneClass: 'text-amber-700 dark:text-amber-300',
              icon: Clock,
            },
            {
              title: 'In Progress',
              value: inProgress,
              note: 'Active execution',
              trend: 'In flight',
              dotClass: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]',
              trendToneClass: 'text-sky-700 dark:text-sky-300',
              icon: Activity,
            },
            {
              title: 'Completed',
              value: completed,
              note: 'Shipped tasks',
              trend: `${completionRate}% done`,
              dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
              trendToneClass: 'text-emerald-700 dark:text-emerald-300',
              icon: CheckCircle2,
            },
          ]
        : [
            {
              title: profile?.custom_role_id ? 'Role Tasks' : 'Assigned Tasks',
              value: currentTasks.length,
              note: 'Scoped to your queue',
              trend: `${completionRate}% done`,
              dotClass: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]',
              trendToneClass: 'text-indigo-700 dark:text-indigo-300',
              icon: ListTodo,
            },
            {
              title: 'To Do',
              value: pending,
              note: 'Ready to claim',
              trend: 'Queued',
              dotClass: 'bg-slate-400',
              trendToneClass: 'text-slate-600 dark:text-slate-300',
              icon: FolderKanban,
            },
            {
              title: 'In Progress',
              value: inProgress,
              note: 'Active sprint work',
              trend: 'In flight',
              dotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]',
              trendToneClass: 'text-amber-700 dark:text-amber-300',
              icon: Activity,
            },
            {
              title: 'Completed',
              value: completed,
              note: 'Finished tasks',
              trend: 'Shipped',
              dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
              trendToneClass: 'text-emerald-700 dark:text-emerald-300',
              icon: CheckCircle2,
            },
            {
              title: 'Upcoming',
              value: upcomingTasks.length,
              note: 'Scheduled deadlines',
              trend: upcomingTasks.length > 0 ? 'Scheduled' : 'All clear',
              dotClass: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.85)]',
              trendToneClass: 'text-rose-700 dark:text-rose-300',
              icon: Clock,
            },
            {
              title: 'Completion',
              value: completionRate,
              suffix: '%',
              note: 'Personal velocity',
              trend: completionRate >= 50 ? 'On pace' : 'Active sprint',
              dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
              trendToneClass: 'text-emerald-700 dark:text-emerald-300',
              icon: Sparkles,
            },
          ]

  const projectTargetRoute = hasPermission(profile, 'projects.view') ? '/projects' : '/tasks'

  return (
    <div className="space-y-6 text-slate-900 dark:text-white">
      {/* Overview Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-slate-900 dark:text-white sm:text-[1.75rem]">
              Good morning, {profile?.full_name?.trim().split(/\s+/)[0] || 'there'}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
              <ShieldCheck size={12} />
              {roleDisplayName}
            </span>
            <Link
              to="/assistant"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 sm:hidden"
            >
              <Sparkles size={11} />
              AI Guardrail: Enforced
            </Link>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-[13px]">{greeting}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {normalizedRole === 'admin' ? (
            <Link
              to="/projects"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_24px_-6px_rgba(15,23,42,0.25)] transition hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-[#050507] dark:shadow-[0_0_24px_-6px_rgba(255,255,255,0.35)] dark:hover:bg-[#E2E8F0]"
            >
              <Plus size={14} strokeWidth={2.5} />
              New project
            </Link>
          ) : (
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition hover:border-slate-300 hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#0A0A0D] dark:text-white dark:hover:border-white/[0.2] dark:hover:bg-white/[0.04]"
            >
              Open tasks <ArrowRight size={13} />
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200"
        >
          <span>Some workspace data could not be loaded: {error}</span>
        </div>
      )}

      {/* 1. Executive Telemetry Strip (Compact 6-Column Dark Hairline KPI Row) */}
      <section aria-label="Workspace telemetry" className="teamflow-fade-rise">
        <div className="grid grid-cols-2 divide-y divide-slate-200/80 dark:divide-white/[0.06] overflow-hidden rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0D] sm:grid-cols-3 sm:divide-x xl:grid-cols-6 xl:divide-y-0">
          {telemetryMetrics.map((metric) => {
            const MetricIcon = metric.icon
            return (
              <div
                key={metric.title}
                className="group flex flex-col justify-between p-4 transition-colors hover:bg-[#F1F5F9]/70 dark:hover:bg-white/[0.02]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">{metric.title}</span>
                  <MetricIcon size={13} className="shrink-0 text-slate-500 transition-colors group-hover:text-indigo-700 dark:group-hover:text-indigo-300" />
                </div>

                <div className="mt-2.5 flex items-baseline gap-1">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    <AnimatedCounter value={metric.value} />
                    {metric.suffix ?? ''}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 dark:border-white/[0.05] pt-2.5 text-[10.5px]">
                  <span className="truncate text-slate-500">{metric.note}</span>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 font-medium ${metric.trendToneClass}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${metric.dotClass}`} />
                    {metric.trend}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 2. Interactive "Project & Sprint Timeline" Gantt View (Signature Qronos Feature) */}
      <section
        aria-label="Project and sprint timeline"
        className="teamflow-fade-rise overflow-hidden rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0D]"
        style={{ animationDelay: '90ms' }}
      >
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200/90 dark:border-white/[0.08] px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <CalendarClock size={15} className="text-indigo-400" />
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                Project &amp; Sprint Timeline
              </h2>
              <span className="rounded-full border border-slate-200/90 dark:border-white/[0.08] bg-[#F1F5F9] dark:bg-[#050507] px-2 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {timelineProjects.length} active {timelineProjects.length === 1 ? 'track' : 'tracks'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {normalizedRole === 'developer'
                ? 'Horizontal delivery tracks mapped to your assigned sprint tasks. Click a track to open workspace details.'
                : 'Horizontal sprint delivery tracks with milestone checkpoints. Click any track to inspect project tasks.'}
            </p>
          </div>

          <Link
            to={projectTargetRoute}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200/90 bg-[#F1F5F9] px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#050507] dark:text-slate-400 dark:hover:border-white/[0.18] dark:hover:text-white sm:self-auto"
          >
            View all <ArrowRight size={13} />
          </Link>
        </div>

        {timelineProjects.length > 0 ? (
          <div className="relative px-4 pb-5 pt-3 sm:px-5">
            {/* Sprint Header Row */}
            <div className="grid grid-cols-4 border-b border-slate-200/80 dark:border-white/[0.06] pb-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {SPRINT_COLUMNS.map((column) => (
                <div key={column} className="flex items-center gap-1.5 pl-2">
                  <span className="h-1 w-1 rounded-full bg-slate-600" />
                  <span>{column}</span>
                </div>
              ))}
            </div>

            {/* Vertical Dashed Grid Overlay + Project Track Rows */}
            <div className="relative mt-4 space-y-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid grid-cols-4"
              >
                {SPRINT_COLUMNS.map((column, index) => (
                  <div
                    key={column}
                    className={index === 0 ? '' : 'border-l border-dashed border-slate-200/80 dark:border-white/[0.05]'}
                  />
                ))}
              </div>

              {timelineProjects.map((project, index) => {
                const projectTasks = currentTasks.filter((task) => task.project_id === project.id)
                const allProjectTasks = tasks.filter((task) => task.project_id === project.id)
                const scopedTasks = normalizedRole === 'developer' ? projectTasks : allProjectTasks
                const doneCount = scopedTasks.filter((task) => task.status === 'completed').length
                const percent = scopedTasks.length ? Math.round((doneCount / scopedTasks.length) * 100) : 0
                const stageIndex = getMilestoneStageIndex(project.status, percent)

                const memberNames = Array.from(
                  new Set([
                    ...(project.manager?.full_name ? [project.manager.full_name] : []),
                    ...allProjectTasks
                      .map((task) => task.assignee?.full_name)
                      .filter((name): name is string => Boolean(name)),
                  ]),
                )

                // Accent scheme rotating emerald, indigo, rose based on completion/status/index
                const accent =
                  project.status === 'completed' || percent === 100
                    ? {
                        square: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]',
                        fill: 'from-emerald-500/25 via-emerald-500/15 to-emerald-400/35 border-emerald-400/25',
                        diamondActive:
                          'border-emerald-300 bg-emerald-400/30 shadow-[0_0_12px_rgba(52,211,153,0.8)]',
                        hoverBorder: 'hover:border-emerald-400/35',
                      }
                    : index % 2 === 0
                      ? {
                          square: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]',
                          fill: 'from-indigo-500/25 via-indigo-500/15 to-cyan-400/30 border-indigo-400/25',
                          diamondActive:
                            'border-indigo-300 bg-indigo-400/35 shadow-[0_0_12px_rgba(129,140,248,0.8)]',
                          hoverBorder: 'hover:border-indigo-400/35',
                        }
                      : {
                          square: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]',
                          fill: 'from-rose-500/25 via-rose-500/15 to-amber-400/25 border-rose-400/25',
                          diamondActive:
                            'border-rose-300 bg-rose-400/35 shadow-[0_0_12px_rgba(251,113,133,0.8)]',
                          hoverBorder: 'hover:border-rose-400/35',
                        }

                // Visual progress bar width on the sprint track: minimum subtle track presence when 0%
                const trackFillWidth = barsReady ? Math.max(percent, project.status === 'planning' ? 14 : 24) : 0

                return (
                  <div key={project.id} className="relative z-10">
                    {/* Track Metadata Row */}
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={`h-2 w-2 shrink-0 rounded-[2px] ${accent.square}`} />
                        <span className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                          {project.project_name}
                        </span>
                        <span className="hidden font-mono text-[10.5px] text-slate-500 sm:inline">
                          {doneCount}/{scopedTasks.length} tasks
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {memberNames.length > 0 && (
                          <div className="hidden items-center -space-x-1.5 sm:flex">
                            {memberNames.slice(0, 3).map((name) => (
                              <span
                                key={name}
                                title={name}
                                className="grid h-5 w-5 place-items-center rounded-full border border-white bg-[#E2E8F0] text-[8.5px] font-bold text-slate-600 dark:border-[#0A0A0D] dark:bg-[#161922] dark:text-slate-200"
                              >
                                {getInitials(name)}
                              </span>
                            ))}
                          </div>
                        )}
                        <ObsidianStatusBadge status={project.status} />
                        <span className="w-9 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                          {percent}%
                        </span>
                      </div>
                    </div>

                    {/* Interactive Horizontal Dark Track Bar */}
                    <button
                      type="button"
                      onClick={() => navigate(projectTargetRoute)}
                      aria-label={`Open ${project.project_name} (${percent}% complete)`}
                      className={`group relative block w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-3 text-left transition ${accent.hoverBorder} hover:bg-[#F1F5F9] dark:border-white/[0.06] dark:bg-white/[0.02] dark:hover:bg-[#0D0E13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40`}
                    >
                      {/* Glowing Gradient Fill Bar */}
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-y-0 left-0 border-r bg-gradient-to-r transition-all duration-700 ease-out motion-reduce:transition-none ${accent.fill}`}
                        style={{ width: `${trackFillWidth}%` }}
                      />

                      {/* 4 Milestone Diamonds Aligned to Sprint Columns */}
                      <div className="relative z-10 grid grid-cols-4 items-center gap-2">
                        {MILESTONE_STAGES.map((stage, sIdx) => {
                          const reached = sIdx <= stageIndex
                          return (
                            <div key={stage.key} className="flex items-center gap-2 pl-1">
                              <span
                                aria-hidden="true"
                                className={`h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] border transition-all ${
                                  reached
                                    ? accent.diamondActive
                                    : 'border-slate-300 dark:border-white/20 bg-[#F1F5F9] dark:bg-[#050507]'
                                }`}
                              />
                              <span className="truncate font-mono text-[10px] font-medium text-slate-600 dark:text-slate-400">
                                {stage.label}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-[#F1F5F9] dark:bg-[#050507] text-slate-500 dark:text-slate-400">
              <Inbox size={18} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">No project timelines yet</p>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Sprint timeline tracks will appear here as projects and tasks are created in your workspace.
            </p>
          </div>
        )}
      </section>

      {/* 3. Bottom Split: Live Recent Activity / Deadlines + Active RBAC & AI Context Scope */}
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Left Panel: Live Recent Activity (Admin) / Upcoming Deadlines */}
        <section
          className="teamflow-fade-rise rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0D] p-5"
          style={{ animationDelay: '160ms' }}
        >
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/[0.06] pb-3.5">
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                {normalizedRole === 'admin' ? 'Recent Activity' : 'Upcoming Deadlines'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {normalizedRole === 'admin'
                  ? 'Live task transitions and assignee activity across teams'
                  : 'Next due dates across your scoped sprint work'}
              </p>
            </div>
            {normalizedRole === 'admin' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 dark:text-emerald-300">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                LIVE
              </span>
            )}
          </div>

          {normalizedRole === 'admin' ? (
            currentTasks.length ? (
              <div className="relative space-y-4 pl-1">
                <div
                  aria-hidden="true"
                  className="absolute bottom-4 left-[19px] top-4 w-px bg-[#E2E8F0] dark:bg-white/[0.08]"
                />
                {currentTasks.slice(0, 5).map((task, index) => {
                  const assigneeName = task.assignee?.full_name ?? 'Unassigned'
                  const avatarInitials = task.assignee?.full_name ? getInitials(task.assignee.full_name) : 'U'
                  return (
                    <div
                      key={task.id}
                      className="teamflow-slide-in-right relative flex items-start gap-3"
                      style={{ animationDelay: `${180 + index * 50}ms` }}
                    >
                      <span
                        title={assigneeName}
                        className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[10px] font-bold ${
                          task.assignee?.full_name
                            ? 'border-indigo-400/30 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                            : 'border-slate-200/90 dark:border-white/[0.1] bg-[#F1F5F9] dark:bg-[#050507] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {avatarInitials}
                      </span>
                      <div className="min-w-0 flex-1 rounded-xl border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/90 dark:bg-[#070709] px-3.5 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{task.title}</p>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500">
                            {formatRelativeTime(task.updated_at, nowMs)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {assigneeName} · {task.project?.project_name ?? 'Project'}
                          </p>
                          <ObsidianStatusBadge status={task.status} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">No workspace activity recorded yet.</div>
            )
          ) : upcoming.length ? (
            <div className="space-y-2.5">
              {upcoming.map((task, index) => (
                <Link
                  key={task.id}
                  to="/tasks"
                  className="teamflow-slide-in-right flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 transition hover:border-slate-300 hover:bg-[#F1F5F9] dark:border-white/[0.06] dark:bg-[#070709] dark:hover:border-white/[0.14] dark:hover:bg-white/[0.03]"
                  style={{ animationDelay: `${180 + index * 50}ms` }}
                >
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-indigo-400/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                    <Clock3 size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{task.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{task.project?.project_name ?? 'Project'}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
                    {task.due_date ? formatTaskDueDate(task.due_date) : 'No date'}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              All caught up — no upcoming deadlines in your queue.
            </div>
          )}
        </section>

        {/* Right Panel: Active RBAC & AI Context Scope */}
        <section
          className="teamflow-fade-rise flex flex-col justify-between rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0D] p-5"
          style={{ animationDelay: '220ms' }}
        >
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-white/[0.06] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-indigo-400/30 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                  <ShieldCheck size={16} />
                </span>
                <div>
                  <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                    Active RBAC &amp; AI Context Scope
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{rolePolicy.badgeLabel}</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                RLS ON
              </span>
            </div>

            <p className="mt-3.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{rolePolicy.scopeSummary}</p>

            {/* Guardrail Allowed / Masked Summary */}
            <div className="mt-3.5 space-y-2 rounded-xl border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/90 dark:bg-[#070709] p-3 text-[11.5px]">
              {rolePolicy.allowedData.slice(0, 2).map((item) => (
                <div key={item} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </div>
              ))}
              {rolePolicy.restrictedData.slice(0, 1).map((item) => (
                <div key={item} className="flex items-start gap-2 text-slate-500 dark:text-slate-400">
                  <LockKeyhole size={13} className="mt-0.5 shrink-0 text-rose-400" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            {/* Role Distribution Pills (Admin) / Active Scope Pills */}
            {normalizedRole === 'admin' ? (
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/90 dark:bg-[#070709] px-2.5 py-2">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Admin</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-white">{roleCounts.admin}</p>
                </div>
                <div className="rounded-lg border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/90 dark:bg-[#070709] px-2.5 py-2">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Manager</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-white">{roleCounts.manager}</p>
                </div>
                <div className="rounded-lg border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/90 dark:bg-[#070709] px-2.5 py-2">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Developer</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-white">{roleCounts.developer}</p>
                </div>
              </div>
            ) : (
              <div className="mt-3.5 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <SlidersHorizontal size={12} className="text-indigo-700 dark:text-indigo-300" />
                  Active role: {roleDisplayName}
                </span>
              </div>
            )}
          </div>

          {/* Bottom Quick Links */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-white/[0.06] pt-3.5">
            <Link
              to="/assistant"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition hover:text-emerald-700 dark:hover:text-emerald-200"
            >
              <Sparkles size={12} />
              Open AI Assistant
            </Link>
            <Link
              to={
                normalizedRole === 'admin'
                  ? '/roles'
                  : hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view')
                    ? '/workload'
                    : '/profile'
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200/90 dark:border-white/[0.08] bg-[#F1F5F9] dark:bg-[#050507] px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white transition hover:border-slate-300 dark:hover:border-white/[0.18]"
            >
              {normalizedRole === 'admin'
                ? 'Manage permissions'
                : hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view')
                  ? 'Team workload'
                  : 'Profile & role'}{' '}
              <ArrowRight size={12} />
            </Link>
          </div>
        </section>
      </div>

      {/* 4. Live Workspace Execution & RBAC Insights Telemetry Panel */}
      <section
        aria-label="Workspace execution and RBAC insights"
        className="teamflow-fade-rise overflow-hidden rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0D]"
        style={{ animationDelay: '260ms' }}
      >
        <div className="grid lg:grid-cols-[215px_1fr]">
          {/* Left Mini-Sidebar Tabs */}
          <aside className="border-b border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-4 lg:border-b-0 lg:border-r">
            <div className="flex items-center gap-2 border-b border-slate-200/80 dark:border-white/[0.06] pb-3 text-xs font-semibold text-slate-900 dark:text-white">
              <span className="grid h-6 w-6 place-items-center rounded-lg border border-indigo-400/30 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                <Activity size={12} />
              </span>
              <span>Telemetry</span>
            </div>

            <div
              role="tablist"
              aria-label="Workspace telemetry views"
              className="mt-3 grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:space-y-1 lg:gap-0"
            >
              {INSIGHTS_TABS.map(({ id, label, icon: TabIcon }) => {
                const selected = insightsTab === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setInsightsTab(id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                      selected
                        ? 'border-slate-200 dark:border-white/[0.12] bg-[#F1F5F9] dark:bg-white/[0.07] text-slate-900 dark:text-white shadow-[0_0_20px_-10px_rgba(99,102,241,0.65)]'
                        : 'border-transparent text-slate-500 hover:bg-[#F1F5F9] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <TabIcon size={13} className={selected ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-500'} />
                      <span className="truncate">{label}</span>
                    </span>
                    {id === 'audit' && insightsData.windowBlockedEvents.length > 0 && (
                      <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-700 dark:text-rose-300">
                        {insightsData.windowBlockedEvents.length}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </aside>

          {/* Right Insights Panel */}
          <div className="p-4 sm:p-5">
            {/* Header + Timeframe Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/[0.06] pb-3.5">
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                  Workspace Execution &amp; RBAC Insights
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Live execution metrics, velocity cadence, and role-scoped security telemetry
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Telemetry timeframe"
                className="inline-flex rounded-full border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-1"
              >
                {INSIGHTS_WINDOWS.map((win) => {
                  const active = insightsWindow === win.id
                  return (
                    <button
                      key={win.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setInsightsWindow(win.id)}
                      className={`rounded-full px-3 py-1 text-[10.5px] font-semibold transition ${
                        active
                          ? 'border border-slate-200 dark:border-white/[0.12] bg-[#F1F5F9] dark:bg-white/[0.08] text-slate-900 dark:text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {win.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 3 Real-Time KPI Cards */}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Active Roles</p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    <AnimatedCounter value={insightsData.activeRolesCount} />
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
                    {insightsData.customRolesCount > 0
                      ? `+${insightsData.customRolesCount} custom ${insightsData.customRolesCount === 1 ? 'role' : 'roles'}`
                      : '3 core roles'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Tasks Completed</p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    <AnimatedCounter value={insightsData.completedInWindow} />
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {insightsData.windowCompletionPct}% completion
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Guardrail Blocks</p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    <AnimatedCounter value={insightsData.windowBlockedEvents.length} />
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                    100% prevented
                  </span>
                </div>
              </div>
            </div>

            {/* Dynamic Tab Body */}
            {insightsTab === 'overview' && (
              <div className="mt-4 grid gap-4 lg:grid-cols-[1.08fr_0.92fr]">
                {/* Dynamic Sprint Velocity Bar Chart */}
                <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Sprint Velocity</span>
                    <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                      {hoveredVelocityIdx !== null
                        ? `${insightsData.bars[hoveredVelocityIdx].label} · ${insightsData.bars[hoveredVelocityIdx].totalCount} ${
                            insightsData.bars[hoveredVelocityIdx].totalCount === 1 ? 'task' : 'tasks'
                          } (${insightsData.bars[hoveredVelocityIdx].completedCount} done)`
                        : 'Hover bars to inspect activity'}
                    </span>
                  </div>

                  <div className="mt-5 flex h-44 items-end gap-1.5 sm:gap-2">
                    {insightsData.bars.map((bar, idx) => (
                      <button
                        key={`${bar.label}-${idx}`}
                        type="button"
                        title={`${bar.label}: ${bar.totalCount} tasks (${bar.completedCount} completed)`}
                        aria-label={`${bar.label}: ${bar.totalCount} tasks`}
                        onMouseEnter={() => setHoveredVelocityIdx(idx)}
                        onMouseLeave={() => setHoveredVelocityIdx(null)}
                        onFocus={() => setHoveredVelocityIdx(idx)}
                        onBlur={() => setHoveredVelocityIdx(null)}
                        className="group relative flex h-full flex-1 flex-col justify-end overflow-hidden rounded-t-sm bg-[#F1F5F9] dark:bg-white/[0.04]"
                      >
                        <div
                          className={`w-full rounded-t-sm transition-all duration-700 ease-out motion-reduce:transition-none ${
                            bar.totalCount > 0
                              ? 'bg-gradient-to-t from-indigo-600 via-indigo-500 to-cyan-400 group-hover:brightness-125'
                              : 'bg-slate-200/90 dark:bg-white/[0.08] group-hover:bg-slate-300 dark:group-hover:bg-white/[0.15]'
                          }`}
                          style={{
                            height: barsReady ? `${bar.heightPct}%` : '0%',
                            transitionDelay: `${idx * 20}ms`,
                          }}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Role Breakdown Table (Strictly 3 Real Roles) */}
                <div className="overflow-hidden rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709]">
                  <div className="border-b border-slate-200/80 dark:border-white/[0.06] px-4 py-3 text-xs font-semibold text-slate-900 dark:text-white">
                    Role Breakdown
                  </div>
                  <div className="grid grid-cols-[1.5fr_0.6fr_0.6fr_0.6fr] border-b border-slate-200/80 dark:border-white/[0.06] px-4 py-2 font-mono text-[10px] text-slate-500">
                    <span>Role</span>
                    <span className="text-right">Users</span>
                    <span className="text-right">Tasks</span>
                    <span className="text-right">Blocks</span>
                  </div>
                  <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                    {insightsData.breakdown.map((row) => (
                      <div
                        key={row.key}
                        className="grid grid-cols-[1.5fr_0.6fr_0.6fr_0.6fr] items-center px-4 py-3 text-xs transition hover:bg-[#F1F5F9]/70 dark:hover:bg-white/[0.02]"
                      >
                        <span className="font-medium text-slate-900 dark:text-white">{row.role}</span>
                        <span className="text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">{row.members}</span>
                        <span className="text-right font-mono tabular-nums text-slate-900 dark:text-white">{row.tasks}</span>
                        <span
                          className={`text-right font-mono tabular-nums font-semibold ${
                            row.blocks > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-indigo-700 dark:text-indigo-300'
                          }`}
                        >
                          {row.blocks}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {insightsTab === 'roles' && (
              <div className="mt-4 space-y-3">
                <div className="grid gap-3 md:grid-cols-3">
                  {insightsData.breakdown.map((row) => (
                    <div key={row.key} className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">{row.role}</span>
                        <span className="rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          {row.members} {row.members === 1 ? 'user' : 'users'}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{row.scope}</p>
                      <div className="mt-3 flex items-center justify-between border-t border-slate-200/80 dark:border-white/[0.06] pt-2.5 font-mono text-[10.5px]">
                        <span className="text-slate-500 dark:text-slate-400">{row.tasks} tasks</span>
                        <span className={row.blocks > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
                          {row.blocks} blocks
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                {customRoles.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-500 dark:text-slate-400">Custom roles:</span>
                      {customRoles.map((custom) => (
                        <span
                          key={custom.id}
                          className="rounded-full border border-slate-200/90 dark:border-white/[0.1] bg-white dark:bg-[#0A0A0D] px-2.5 py-0.5 text-[11px] font-medium text-slate-900 dark:text-white"
                        >
                          {custom.name}
                        </span>
                      ))}
                    </div>
                    {normalizedRole === 'admin' && (
                      <Link to="/roles" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline">
                        Configure <ArrowRight size={12} />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}

            {insightsTab === 'guardrails' && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-4">
                  <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.06] pb-2.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Active Guardrail Policy</span>
                    <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      100% ENFORCED
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{rolePolicy.scopeSummary}</p>
                  <div className="mt-3 space-y-1.5 text-[11px]">
                    {rolePolicy.allowedData.slice(0, 2).map((line) => (
                      <p key={line} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                        <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400" />
                        <span>{line}</span>
                      </p>
                    ))}
                    {rolePolicy.restrictedData.slice(0, 2).map((line) => (
                      <p key={line} className="flex items-start gap-2 text-slate-500 dark:text-slate-400">
                        <LockKeyhole size={12} className="mt-0.5 shrink-0 text-rose-400" />
                        <span>{line}</span>
                      </p>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-4">
                  <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.06] pb-2.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Intercepted Prompts by Role</span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {insightsData.windowBlockedEvents.length} total
                    </span>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {insightsData.breakdown.map((row) => {
                      const share = insightsData.windowBlockedEvents.length
                        ? Math.round((row.blocks / insightsData.windowBlockedEvents.length) * 100)
                        : 0
                      return (
                        <div key={row.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-900 dark:text-white">{row.role}</span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {row.blocks} {row.blocks === 1 ? 'block' : 'blocks'} ({share}%)
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-white/[0.06]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-indigo-500 transition-all duration-500"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {insightsTab === 'audit' && (
              <div className="mt-4 rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#070709] p-4">
                <div className="mb-3 flex items-center justify-between border-b border-slate-200/80 dark:border-white/[0.06] pb-2.5">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">Recent Security &amp; RBAC Audit Stream</span>
                  {normalizedRole === 'admin' && (
                    <Link to="/roles" className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline">
                      Full Audit Log <ArrowRight size={11} />
                    </Link>
                  )}
                </div>

                {insightsData.windowAuditEvents.length > 0 ? (
                  <div className="space-y-2">
                    {insightsData.windowAuditEvents.slice(0, 5).map((event) => (
                      <div
                        key={event.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#0A0A0D] px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${
                              event.category === 'guardrail_block'
                                ? 'border-rose-400/30 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'border-indigo-400/30 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            }`}
                          >
                            {event.category === 'guardrail_block' ? <ShieldAlert size={13} /> : <UserCheck size={13} />}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-900 dark:text-white">{event.message}</p>
                            <p className="mt-0.5 truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                              {event.actor_name} · {event.actor_role}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${
                              event.status === 'Blocked'
                                ? 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {event.status}
                          </span>
                          <span className="font-mono text-[9.5px] text-slate-500">
                            {formatRelativeTime(event.created_at, nowMs)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No guardrail blocks or RBAC audit events recorded in this timeframe yet.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
