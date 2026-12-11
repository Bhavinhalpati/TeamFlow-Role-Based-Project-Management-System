import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, BriefcaseBusiness, CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorBanner, inputClass, Loading, StatusPill } from '../components/ui'
import { supabase } from '../lib/supabase'
import type { ProjectStatus, TaskStatus } from '../types'

type CalendarTask = {
  id: string
  title: string
  project_id: string
  due_date: string | null
  status: TaskStatus
  project?: { project_name: string }[] | { project_name: string } | null
}

type CalendarProject = {
  id: string
  project_name: string
  deadline: string | null
  status: ProjectStatus
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function monthDays(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = new Date(firstDay.getFullYear(), firstDay.getMonth(), 1 - firstDay.getDay())
  const daysInCalendar = Math.ceil((firstDay.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7) * 7
  return Array.from({ length: daysInCalendar }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
}

function startOfWeek(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay())
}

function weekDays(weekStart: Date) {
  return Array.from({ length: 7 }, (_, index) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index))
}

function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  const parsed = new Date(date.includes('T') ? date : `${date}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(undefined, options)
}

function getTaskProjectName(project: CalendarTask['project']) {
  if (!project) return 'Project'
  return (Array.isArray(project) ? project[0]?.project_name : project.project_name) ?? 'Project'
}

export function CalendarPage() {
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month')
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [tasks, setTasks] = useState<CalendarTask[]>([])
  const [projects, setProjects] = useState<CalendarProject[]>([])
  const [projectFilter, setProjectFilter] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [todayKey] = useState(() => dateKey(new Date()))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const days = useMemo(() => (viewMode === 'week' ? weekDays(weekStart) : monthDays(month)), [month, viewMode, weekStart])
  const rangeStart = dateKey(days[0])
  const rangeEnd = dateKey(days[days.length - 1])

  const load = useCallback(
    async (isActive: () => boolean) => {
      const [taskResult, projectResult] = await Promise.all([
        supabase
          .from('tasks')
          .select('id, title, project_id, due_date, status, project:projects(project_name)')
          .gte('due_date', rangeStart)
          .lte('due_date', rangeEnd)
          .order('due_date'),
        supabase.from('projects').select('id, project_name, deadline, status').order('project_name'),
      ])
      if (!isActive()) return
      const loadError = taskResult.error || projectResult.error
      if (loadError) setError(loadError.message)
      setTasks((taskResult.data ?? []) as CalendarTask[])
      setProjects((projectResult.data ?? []) as CalendarProject[])
      setLoading(false)
    },
    [rangeEnd, rangeStart],
  )

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react/set-state-in-effect -- State is updated after the Supabase requests complete.
    load(() => active).catch((loadError: Error) => {
      if (active) {
        setError(loadError.message)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [load])

  const applyRangeUpdate = (
    nextMode: 'month' | 'week',
    nextMonth: Date,
    nextWeekStart: Date,
    nextSelectedDate: string,
  ) => {
    const nextDays = nextMode === 'week' ? weekDays(nextWeekStart) : monthDays(nextMonth)
    const nextStart = dateKey(nextDays[0])
    const nextEnd = dateKey(nextDays[nextDays.length - 1])
    if (nextStart !== rangeStart || nextEnd !== rangeEnd) {
      setLoading(true)
    }
    setError('')
    setViewMode(nextMode)
    setMonth(nextMonth)
    setWeekStart(nextWeekStart)
    setSelectedDate(nextSelectedDate)
  }

  const changeMonth = (next: Date) => {
    applyRangeUpdate(viewMode, next, startOfWeek(next), dateKey(next))
  }

  const stepRange = (direction: -1 | 1) => {
    if (viewMode === 'week') {
      const nextWeekStart = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + direction * 7)
      applyRangeUpdate(
        'week',
        new Date(nextWeekStart.getFullYear(), nextWeekStart.getMonth(), 1),
        nextWeekStart,
        dateKey(nextWeekStart),
      )
    } else {
      changeMonth(new Date(month.getFullYear(), month.getMonth() + direction, 1))
    }
  }

  const jumpToToday = () => {
    const today = new Date()
    applyRangeUpdate(
      viewMode,
      new Date(today.getFullYear(), today.getMonth(), 1),
      startOfWeek(today),
      dateKey(today),
    )
  }

  const switchViewMode = (nextMode: 'month' | 'week') => {
    if (nextMode === viewMode) return
    const selected = new Date(`${selectedDate}T00:00:00`)
    if (nextMode === 'week') {
      applyRangeUpdate('week', month, startOfWeek(selected), selectedDate)
    } else {
      applyRangeUpdate('month', new Date(selected.getFullYear(), selected.getMonth(), 1), weekStart, selectedDate)
    }
  }

  const events = useMemo(() => {
    const taskEvents = tasks
      .filter((task) => task.due_date && (!projectFilter || task.project_id === projectFilter))
      .map((task) => ({
        id: `task-${task.id}`,
        date: task.due_date as string,
        title: task.title,
        subtitle: getTaskProjectName(task.project),
        kind: 'task' as const,
        status: task.status,
        href: `/tasks?task=${task.id}`,
      }))
    const projectEvents = projects
      .filter(
        (project) =>
          project.deadline && project.deadline >= rangeStart && project.deadline <= rangeEnd && (!projectFilter || project.id === projectFilter),
      )
      .map((project) => ({
        id: `project-${project.id}`,
        date: project.deadline as string,
        title: project.project_name,
        subtitle: 'Project deadline',
        kind: 'project' as const,
        status: project.status,
        href: `/tasks?project=${project.id}`,
      }))
    return [...taskEvents, ...projectEvents].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
  }, [projectFilter, projects, rangeEnd, rangeStart, tasks])

  const eventsByDate = useMemo(() => {
    const result = new Map<string, typeof events>()
    for (const event of events) result.set(event.date, [...(result.get(event.date) ?? []), event])
    return result
  }, [events])

  const availableProjects = useMemo(() => {
    const result = new Map<string, string>()
    for (const task of tasks) result.set(task.project_id, getTaskProjectName(task.project))
    for (const project of projects) result.set(project.id, project.project_name)
    return [...result.entries()]
  }, [projects, tasks])

  const selectedEvents = eventsByDate.get(selectedDate) ?? []
  const taskEventCount = events.filter((event) => event.kind === 'task').length
  const projectEventCount = events.length - taskEventCount

  if (loading) return <Loading label="Loading your calendar…" />

  const summary = [
    {
      label: 'Scheduled items',
      value: events.length,
      caption: viewMode === 'week' ? 'Events in this week view' : 'Events in this month view',
      icon: CalendarDays,
      iconTone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
    },
    {
      label: 'Task deadlines',
      value: taskEventCount,
      caption: 'Due dates across your tasks',
      icon: Clock3,
      iconTone: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
    },
    {
      label: 'Project milestones',
      value: projectEventCount,
      caption: 'Deadlines for visible projects',
      icon: BriefcaseBusiness,
      iconTone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
  ]

  const rangeHeading =
    viewMode === 'week'
      ? `${days[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${days[6].toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}`
      : month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Calendar
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Stay ahead of upcoming work with a clear view of task due dates and project milestones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Month / Week Toggle Pill */}
          <div
            role="tablist"
            aria-label="Calendar view mode"
            className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-white/[0.08] dark:bg-[#0A0A0D]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'month'}
              onClick={() => switchViewMode('month')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'month'
                  ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05]'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'week'}
              onClick={() => switchViewMode('week')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'week'
                  ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05]'
              }`}
            >
              Week
            </button>
          </div>

          <select
            aria-label="Filter calendar by project"
            className={`${inputClass} min-w-44 py-2 text-xs sm:w-48`}
            value={projectFilter}
            onChange={(event) => setProjectFilter(event.target.value)}
          >
            <option value="">All projects</option>
            {availableProjects.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={jumpToToday}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white px-3.5 text-xs font-semibold text-slate-900 shadow-xs transition hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/15 dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-slate-200 dark:hover:border-white/[0.18] dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            Today
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Summary Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {summary.map(({ label, value, caption, icon: Icon, iconTone }) => (
          <div
            key={label}
            className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-indigo-200 dark:border-white/[0.08] dark:bg-[#0A0A0D]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
                <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
              </div>
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTone}`}>
                <Icon size={18} />
              </span>
            </div>
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">{caption}</p>
          </div>
        ))}
      </div>

      {/* Main Scheduler + Selected Day Panel */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 px-4 py-4 sm:flex-row sm:items-center sm:px-5 dark:border-white/[0.08]">
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-xl border border-slate-200/80 bg-slate-50/60 p-1 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                <button
                  aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
                  onClick={() => stepRange(-1)}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900 hover:shadow-xs dark:text-slate-300 dark:hover:bg-[#182230] dark:hover:text-white"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
                  onClick={() => stepRange(1)}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900 hover:shadow-xs dark:text-slate-300 dark:hover:bg-[#182230] dark:hover:text-white"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
              <div>
                <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                  {rangeHeading}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {events.length} scheduled {events.length === 1 ? 'item' : 'items'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                Task due
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Project milestone
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-px border-b border-slate-200/80 bg-slate-200/70 dark:border-white/[0.08] dark:bg-[#0E0E12]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <span
                key={day}
                className="bg-slate-50/90 px-1 py-2.5 text-center text-[10px] font-bold uppercase tracking-[.12em] text-slate-400 sm:text-[11px] dark:bg-[#0E0E12] dark:text-slate-400"
              >
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-200/70 dark:bg-[#0E0E12]">
            {days.map((day) => {
              const key = dateKey(day)
              const dayEvents = eventsByDate.get(key) ?? []
              const isCurrentMonth = viewMode === 'week' || day.getMonth() === month.getMonth()
              const isToday = key === todayKey
              const isSelected = selectedDate === key

              return (
                <button
                  key={key}
                  onClick={() => {
                    if (viewMode === 'month' && !isCurrentMonth) changeMonth(new Date(day.getFullYear(), day.getMonth(), 1))
                    setSelectedDate(key)
                  }}
                  aria-label={`${day.toLocaleDateString()}, ${dayEvents.length} events`}
                  aria-pressed={isSelected}
                  className={`group flex flex-col px-1.5 py-2 text-left transition hover:bg-indigo-50/35 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 sm:px-2.5 sm:py-2.5 dark:hover:bg-white/[0.05] ${
                    viewMode === 'week' ? 'min-h-44 sm:min-h-72' : 'min-h-20 sm:min-h-28'
                  } ${
                    isSelected
                      ? 'bg-indigo-50/55 text-slate-800 shadow-[inset_0_0_0_1.5px_#6366f1] dark:bg-indigo-950/30 dark:text-white'
                      : !isCurrentMonth
                        ? 'bg-slate-50/70 text-slate-300 dark:bg-[#0A0A0D] dark:text-slate-600'
                        : 'bg-white text-slate-700 dark:bg-[#0A0A0D] dark:text-slate-200'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold transition ${
                        isToday
                          ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
                          : isSelected
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200'
                            : isCurrentMonth
                              ? 'text-slate-700 group-hover:bg-slate-100 dark:text-slate-200 dark:group-hover:bg-[#222f40]'
                              : 'text-slate-300 dark:text-slate-600'
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    {isToday && (
                      <span className="hidden rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-700 md:inline-block dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                        Today
                      </span>
                    )}
                  </div>

                  <span className="mt-2 hidden w-full space-y-1.5 sm:block">
                    {dayEvents.slice(0, viewMode === 'week' ? 5 : 2).map((event) => (
                      <span
                        key={event.id}
                        className={`flex min-w-0 items-center gap-1.5 rounded-md border px-1.5 py-1 text-[10px] font-semibold ${
                          event.kind === 'project'
                            ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            event.kind === 'project' ? 'bg-emerald-500' : 'bg-indigo-500'
                          }`}
                        />
                        <span className="truncate">
                          {event.kind === 'project' ? 'Milestone: ' : ''}
                          {event.title}
                        </span>
                      </span>
                    ))}
                    {dayEvents.length > (viewMode === 'week' ? 5 : 2) && (
                      <span className="block pl-1.5 text-[10px] font-semibold text-slate-400">
                        +{dayEvents.length - (viewMode === 'week' ? 5 : 2)} more
                      </span>
                    )}
                  </span>

                  {dayEvents.length > 0 && (
                    <span className="mt-2 flex gap-1 sm:hidden">
                      {dayEvents.slice(0, 3).map((event) => (
                        <span
                          key={event.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            event.kind === 'project' ? 'bg-emerald-500' : 'bg-indigo-500'
                          }`}
                        />
                      ))}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </section>

        {/* Selected Day Side Panel */}
        <aside className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          <div className="border-b border-slate-200/80 bg-slate-50/80 px-5 py-5 dark:border-white/[0.08] dark:bg-[#0E0E12]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[10.5px] font-bold uppercase tracking-[.14em] text-indigo-600 dark:text-indigo-300">
                    Selected day
                  </p>
                  {selectedDate === todayKey && (
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                      Today
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-xl font-bold leading-tight text-slate-900 dark:text-white">
                  {formatDate(selectedDate, { weekday: 'long' })}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {formatDate(selectedDate, { month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200/80 bg-white text-indigo-600 shadow-xs dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-indigo-300">
                <CalendarDays size={19} />
              </span>
            </div>
            <p className="mt-4 inline-flex rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-2xs dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-slate-300">
              {selectedEvents.length} scheduled {selectedEvents.length === 1 ? 'item' : 'items'}
            </p>
          </div>

          <div className="p-4">
            {selectedEvents.length ? (
              <div className="space-y-2.5">
                {selectedEvents.map((event) => (
                  <Link
                    key={event.id}
                    to={event.href}
                    className="group flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/30 dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:hover:bg-white/[0.05]"
                  >
                    <span
                      className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                        event.kind === 'project'
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                      }`}
                    >
                      {event.kind === 'project' ? <BriefcaseBusiness size={16} /> : <Clock3 size={16} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {event.title}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                        {event.kind === 'project' ? 'Project milestone' : event.subtitle}
                      </span>
                      <span className="mt-2 inline-flex">
                        <StatusPill status={event.status} />
                      </span>
                    </span>
                    <ArrowRight
                      size={15}
                      className="mt-1 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600"
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="flex min-h-48 flex-col items-center justify-center px-3 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl border border-slate-200/80 bg-slate-50 text-slate-400 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                  <CalendarDays size={21} />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Nothing scheduled</h3>
                <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500 dark:text-slate-400">
                  No accessible task due dates or project deadlines fall on this day.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
