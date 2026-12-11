import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gauge,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorBanner, Loading, StatusPill } from '../components/ui'
import { supabase } from '../lib/supabase'
import type { Priority, TaskStatus } from '../types'

type WorkloadRow = {
  user_id: string
  full_name: string
  role_name: string
  project_count: number
  total_tasks: number
  todo_tasks: number
  in_progress_tasks: number
  review_tasks: number
  completed_tasks: number
  overdue_tasks: number
}

type WorkloadTask = {
  id: string
  title: string
  status: TaskStatus
  priority: Priority
  due_date: string | null
  assigned_to: string | null
  claimed_by: string | null
  project?: { project_name: string }[] | { project_name: string } | null
}

const CAPACITY_TARGET_TASKS = 5

function getInitials(name: string | null | undefined) {
  return (
    (name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase() || 'U'
  )
}

function formatDueDate(value: string) {
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function getUtilizationConfig(activeTasks: number) {
  const percent = Math.round((activeTasks / CAPACITY_TARGET_TASKS) * 100)
  if (percent > 95) {
    return {
      percent,
      barWidth: 100,
      label: 'Overloaded',
      barClass: 'bg-gradient-to-r from-rose-500 to-rose-600',
      pillClass: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200',
    }
  }
  if (percent >= 75) {
    return {
      percent,
      barWidth: Math.min(100, percent),
      label: 'Near capacity',
      barClass: 'bg-gradient-to-r from-amber-500 to-amber-600',
      pillClass: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
    }
  }
  return {
    percent,
    barWidth: Math.min(100, percent),
    label: 'Available',
    barClass: 'bg-gradient-to-r from-emerald-500 to-emerald-600',
    pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  }
}

function WorkloadKpiCard({
  title,
  value,
  subtext,
  pill,
  pillTone,
  icon: Icon,
  iconTone,
}: {
  title: string
  value: string | number
  subtext: string
  pill: string
  pillTone: string
  icon: LucideIcon
  iconTone: string
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-indigo-200 dark:border-white/[0.08] dark:bg-[#0A0A0D]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">{value}</p>
        </div>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTone}`}>
          <Icon size={19} />
        </span>
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-white/[0.08]">
        <span className="truncate text-xs text-slate-500 dark:text-slate-400">{subtext}</span>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pillTone}`}>{pill}</span>
      </div>
    </div>
  )
}

export function WorkloadPage() {
  const [rows, setRows] = useState<WorkloadRow[]>([])
  const [tasks, setTasks] = useState<WorkloadTask[]>([])
  const [expandedIds, setExpandedIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [workloadResult, taskResult] = await Promise.all([
        supabase.rpc('get_team_workload'),
        supabase
          .from('tasks')
          .select('id, title, status, priority, due_date, assigned_to, claimed_by, project:projects(project_name)')
          .order('due_date'),
      ])
      if (workloadResult.error) setError(workloadResult.error.message)
      setRows((workloadResult.data ?? []) as WorkloadRow[])
      if (!taskResult.error) setTasks((taskResult.data ?? []) as WorkloadTask[])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load team workload.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- State is updated after the Supabase request completes.
    void load()
  }, [load])

  const toggleExpand = (userId: string) => {
    setExpandedIds((current) => (current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]))
  }

  const metrics = useMemo(() => {
    const totals = rows.reduce(
      (result, row) => {
        const active = row.todo_tasks + row.in_progress_tasks + row.review_tasks
        const util = getUtilizationConfig(active)
        return {
          tasks: result.tasks + row.total_tasks,
          active: result.active + active,
          overdue: result.overdue + row.overdue_tasks,
          completed: result.completed + row.completed_tasks,
          overallocated: result.overallocated + (util.percent > 95 ? 1 : 0),
          available: result.available + (util.percent < 75 ? 1 : 0),
          utilizationSum: result.utilizationSum + util.percent,
        }
      },
      { tasks: 0, active: 0, overdue: 0, completed: 0, overallocated: 0, available: 0, utilizationSum: 0 },
    )
    const avgCapacity = rows.length ? Math.round(totals.utilizationSum / rows.length) : 0
    return { ...totals, avgCapacity }
  }, [rows])

  if (loading) return <Loading label="Loading team workload…" />

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Team workload
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Monitor active capacity, balance assignments, and catch overallocated teammates early.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-xs sm:self-auto dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-slate-300">
          <CheckCircle2 size={15} className="text-emerald-600" />
          <span>{metrics.completed} completed</span>
          <span className="text-slate-300">·</span>
          <span>{metrics.tasks} total assigned</span>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Top Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <WorkloadKpiCard
          title="Total Capacity"
          value={`${metrics.avgCapacity}%`}
          subtext={`${rows.length} active members · ${metrics.active} active tasks`}
          pill={`${CAPACITY_TARGET_TASKS} tasks / cap`}
          pillTone="border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200"
          icon={Gauge}
          iconTone="bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
        />
        <WorkloadKpiCard
          title="Overallocated Members"
          value={metrics.overallocated}
          subtext={`${metrics.overdue} overdue tasks across teams`}
          pill={metrics.overallocated > 0 ? '> 95% load' : 'Balanced'}
          pillTone={
            metrics.overallocated > 0
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
          }
          icon={AlertTriangle}
          iconTone="bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
        />
        <WorkloadKpiCard
          title="Available Bandwidth"
          value={metrics.available}
          subtext="Members below 75% utilization"
          pill="Ready for tasks"
          pillTone="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
          icon={CheckCircle2}
          iconTone="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"
        />
      </div>

      {/* Individual Capacity Rows */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">Individual capacity</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any teammate row to expand their task breakdown.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              &lt; 75%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              75–95%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              &gt; 95% Overloaded
            </span>
          </div>
        </div>

        {rows.length ? (
          <div className="space-y-3">
            {rows.map((row) => {
              const active = row.todo_tasks + row.in_progress_tasks + row.review_tasks
              const util = getUtilizationConfig(active)
              const isExpanded = expandedIds.includes(row.user_id)
              const memberTasks = tasks.filter((task) => task.assigned_to === row.user_id || task.claimed_by === row.user_id)

              return (
                <article
                  key={row.user_id}
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition hover:border-indigo-200 dark:border-white/[0.08] dark:bg-[#0A0A0D]"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(row.user_id)}
                    className="flex w-full flex-col gap-4 p-4 text-left transition hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/30 sm:p-5 lg:flex-row lg:items-center lg:justify-between dark:hover:bg-white/[0.05]"
                  >
                    {/* Member Identity + Role Badge */}
                    <div className="flex min-w-0 items-center gap-3.5 lg:w-72 lg:shrink-0">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                        {getInitials(row.full_name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{row.full_name}</p>
                          <span className="rounded-full border border-indigo-200/80 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200">
                            {row.role_name}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {row.project_count} {row.project_count === 1 ? 'project' : 'projects'} ·{' '}
                          <span className="font-semibold text-slate-900 dark:text-white">{row.total_tasks}</span> assigned
                          {row.overdue_tasks > 0 && (
                            <span className="ml-2 font-semibold text-rose-600 dark:text-rose-400">
                              · {row.overdue_tasks} overdue
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Utilization Progress Bar */}
                    <div className="flex flex-1 items-center gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-500 dark:text-slate-400">
                            {active} active {active === 1 ? 'task' : 'tasks'} · {row.completed_tasks} completed
                          </span>
                          <span className="font-bold tabular-nums text-slate-900 dark:text-white">{util.percent}%</span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-[#0E0E12]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${util.barClass}`}
                            style={{ width: `${util.barWidth}%` }}
                          />
                        </div>
                      </div>

                      <span className={`hidden shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${util.pillClass}`}>
                        {util.label}
                      </span>

                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </span>
                    </div>
                  </button>

                  {/* Expandable Task Breakdown */}
                  {isExpanded && (
                    <div className="border-t border-slate-200/80 bg-slate-50/70 px-4 py-4 sm:px-5 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                      <div className="mb-3.5 flex flex-wrap items-center gap-2">
                        {[
                          { label: 'To do', count: row.todo_tasks, tone: 'bg-slate-200/80 text-slate-700 dark:bg-[#0E0E12] dark:text-slate-300' },
                          { label: 'In progress', count: row.in_progress_tasks, tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200' },
                          { label: 'In review', count: row.review_tasks, tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-200' },
                          { label: 'Completed', count: row.completed_tasks, tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200' },
                          { label: 'Overdue', count: row.overdue_tasks, tone: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200' },
                        ].map((stage) => (
                          <span
                            key={stage.label}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${stage.tone}`}
                          >
                            <span>{stage.label}:</span>
                            <span className="tabular-nums font-bold">{stage.count}</span>
                          </span>
                        ))}
                      </div>

                      {memberTasks.length ? (
                        <div className="space-y-2">
                          {memberTasks.map((task) => {
                            const projectName = Array.isArray(task.project)
                              ? task.project[0]?.project_name
                              : task.project?.project_name
                            return (
                              <Link
                                key={task.id}
                                to={`/tasks?task=${task.id}`}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs transition hover:border-indigo-200 hover:bg-indigo-50/20 dark:border-white/[0.08] dark:bg-[#0A0A0D]"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-slate-900 dark:text-white">{task.title}</p>
                                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {projectName ?? 'Project'}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <StatusPill status={task.priority} />
                                  <StatusPill status={task.status} />
                                  {task.due_date && (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                      <CalendarDays size={12} className="text-slate-400" />
                                      {formatDueDate(task.due_date)}
                                    </span>
                                  )}
                                  <ArrowRight size={13} className="text-slate-300" />
                                </div>
                              </Link>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">No individual task items visible in this breakdown.</p>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <EmptyState
            title="No team workload yet"
            description="Members and task statistics will appear here for projects you manage."
          />
        )}
      </section>
    </div>
  )
}
