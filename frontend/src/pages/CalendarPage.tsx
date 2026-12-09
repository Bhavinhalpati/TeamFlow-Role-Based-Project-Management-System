import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, BriefcaseBusiness, CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, ErrorBanner, inputClass, Loading, StatusPill } from '../components/ui'
import { supabase } from '../lib/supabase'
import type { ProjectStatus, TaskStatus } from '../types'

type CalendarTask = {
  id: string
  title: string
  project_id: string
  due_date: string | null
  status: TaskStatus
  project?: { project_name: string }[] | null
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

function formatDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, options)
}

export function CalendarPage() {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [tasks, setTasks] = useState<CalendarTask[]>([])
  const [projects, setProjects] = useState<CalendarProject[]>([])
  const [projectFilter, setProjectFilter] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [todayKey] = useState(() => dateKey(new Date()))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const days = useMemo(() => monthDays(month), [month])
  const rangeStart = dateKey(days[0])
  const rangeEnd = dateKey(days[days.length - 1])

  const load = useCallback(async (isActive: () => boolean) => {
    const [taskResult, projectResult] = await Promise.all([
      supabase.from('tasks')
        .select('id, title, project_id, due_date, status, project:projects(project_name)')
        .gte('due_date', rangeStart)
        .lte('due_date', rangeEnd)
        .order('due_date'),
      supabase.from('projects')
        .select('id, project_name, deadline, status')
        .order('project_name'),
    ])
    if (!isActive()) return
    const loadError = taskResult.error || projectResult.error
    if (loadError) setError(loadError.message)
    setTasks((taskResult.data ?? []) as CalendarTask[])
    setProjects((projectResult.data ?? []) as CalendarProject[])
    setLoading(false)
  }, [rangeEnd, rangeStart])

  useEffect(() => {
    let active = true
    load(() => active).catch((loadError: Error) => {
      if (active) { setError(loadError.message); setLoading(false) }
    })
    return () => { active = false }
  }, [load])

  const changeMonth = (next: Date) => {
    setLoading(true)
    setError('')
    setMonth(next)
    setSelectedDate(dateKey(next))
  }

  const events = useMemo(() => {
    const taskEvents = tasks
      .filter((task) => task.due_date && (!projectFilter || task.project_id === projectFilter))
      .map((task) => ({
        id: `task-${task.id}`,
        date: task.due_date as string,
        title: task.title,
        subtitle: task.project?.[0]?.project_name ?? 'Project',
        kind: 'task' as const,
        status: task.status,
        href: `/tasks?task=${task.id}`,
      }))
    const projectEvents = projects
      .filter((project) => project.deadline && project.deadline >= rangeStart && project.deadline <= rangeEnd && (!projectFilter || project.id === projectFilter))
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
    for (const task of tasks) result.set(task.project_id, task.project?.[0]?.project_name ?? 'Project')
    for (const project of projects) result.set(project.id, project.project_name)
    return [...result.entries()]
  }, [projects, tasks])
  const selectedEvents = eventsByDate.get(selectedDate) ?? []
  const taskEventCount = events.filter((event) => event.kind === 'task').length
  const projectEventCount = events.length - taskEventCount

  if (loading) return <Loading label="Loading your calendar…" />

  const summary = [
    { label: 'Scheduled items', value: events.length, caption: 'Events in this month view' },
    { label: 'Task deadlines', value: taskEventCount, caption: 'Due dates across your tasks' },
    { label: 'Project deadlines', value: projectEventCount, caption: 'Dates for visible projects' },
  ]

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
      <div>
        <h1 className="text-[1.65rem] leading-8 font-semibold tracking-tight text-ink">Calendar</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted">Stay ahead of upcoming work with a clear view of your task due dates and project deadlines.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select aria-label="Filter calendar by project" className={`${inputClass} min-w-48`} value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
          <option value="">All projects</option>
          {availableProjects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <Button variant="secondary" className="shrink-0" onClick={() => { const today = new Date(); changeMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelectedDate(dateKey(today)) }}>Today</Button>
      </div>
    </div>

    {error && <ErrorBanner message={error} />}

    <div className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-3">
      {summary.map(({ label, value, caption }) => <div key={label} className="min-w-0 bg-white px-4 py-4 sm:px-5">
        <p className="text-xs font-semibold text-muted">{label}</p>
        <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{caption}</p>
      </div>)}
    </div>

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1">
              <button aria-label="Previous month" onClick={() => changeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-ink"><ChevronLeft size={18} /></button>
              <button aria-label="Next month" onClick={() => changeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-ink"><ChevronRight size={18} /></button>
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
              <p className="text-xs text-muted">{events.length} scheduled {events.length === 1 ? 'item' : 'items'}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue-500" />Task due</span>
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-500" />Project deadline</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-px border-b border-slate-200 bg-slate-100">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day} className="bg-slate-50 px-1 py-3 text-center text-[10px] font-bold uppercase tracking-[.12em] text-slate-400 sm:text-[11px]">{day}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-px bg-slate-100">
          {days.map((day) => {
            const key = dateKey(day)
            const dayEvents = eventsByDate.get(key) ?? []
            const isCurrentMonth = day.getMonth() === month.getMonth()
            const isSelected = selectedDate === key
            return <button
              key={key}
              onClick={() => {
                if (!isCurrentMonth) changeMonth(new Date(day.getFullYear(), day.getMonth(), 1))
                setSelectedDate(key)
              }}
              aria-label={`${day.toLocaleDateString()}, ${dayEvents.length} events`}
              aria-pressed={isSelected}
              className={`group min-h-20 bg-white px-1.5 py-2 text-left transition hover:bg-blue-50/40 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand sm:min-h-28 sm:px-2.5 sm:py-2.5 ${!isCurrentMonth ? 'bg-slate-50/70 text-slate-300' : 'text-slate-700'} ${isSelected ? 'bg-blue-50/70 shadow-[inset_0_0_0_1px_#c7d2fe]' : ''}`}
            >
              <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold transition ${key === todayKey ? 'bg-brand text-white shadow-sm' : isSelected ? 'bg-white text-brand ring-1 ring-blue-200' : isCurrentMonth ? 'text-slate-700 group-hover:bg-white' : 'text-slate-300'}`}>{day.getDate()}</span>
              <span className="mt-2 hidden space-y-1.5 sm:block">
                {dayEvents.slice(0, 2).map((event) => <span key={event.id} className={`flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-[10px] font-semibold ${event.kind === 'project' ? 'bg-sky-50 text-sky-700' : 'bg-blue-50 text-blue-700'}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${event.kind === 'project' ? 'bg-sky-500' : 'bg-blue-500'}`} />
                  <span className="truncate">{event.kind === 'project' ? 'Project: ' : ''}{event.title}</span>
                </span>)}
                {dayEvents.length > 2 && <span className="block pl-1.5 text-[10px] font-medium text-slate-400">+{dayEvents.length - 2} more</span>}
              </span>
              {dayEvents.length > 0 && <span className="mt-2 flex gap-1 sm:hidden">{dayEvents.slice(0, 3).map((event) => <span key={event.id} className={`h-1.5 w-1.5 rounded-full ${event.kind === 'project' ? 'bg-sky-500' : 'bg-blue-500'}`} />)}</span>}
            </button>
          })}
        </div>
      </section>

      <aside className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.12em] text-brand">Selected day</p>
              <h2 className="mt-2 text-xl font-bold leading-tight text-ink">{formatDate(selectedDate, { weekday: 'long' })}</h2>
              <p className="mt-1 text-sm text-muted">{formatDate(selectedDate, { month: 'long', day: 'numeric', year: 'numeric' })}</p>
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand shadow-sm"><CalendarDays size={19} /></span>
          </div>
          <p className="mt-4 inline-flex rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">{selectedEvents.length} scheduled {selectedEvents.length === 1 ? 'item' : 'items'}</p>
        </div>
        <div className="p-4">
          {selectedEvents.length ? <div className="space-y-2">
            {selectedEvents.map((event) => <Link key={event.id} to={event.href} className="group flex items-start gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-blue-100 hover:bg-blue-50/40">
              <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${event.kind === 'project' ? 'bg-sky-50 text-sky-600' : 'bg-blue-50 text-blue-600'}`}>{event.kind === 'project' ? <BriefcaseBusiness size={16} /> : <Clock3 size={16} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{event.title}</span>
                <span className="mt-1 block truncate text-xs text-muted">{event.kind === 'project' ? 'Project deadline' : event.subtitle}</span>
                <span className="mt-2 inline-flex"><StatusPill status={event.status} /></span>
              </span>
              <ArrowRight size={15} className="mt-1 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand" />
            </Link>)}
          </div> : <div className="flex min-h-48 flex-col items-center justify-center px-3 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-slate-400"><CalendarDays size={21} /></span>
            <h3 className="mt-3 text-sm font-semibold text-ink">Nothing scheduled</h3>
            <p className="mt-1 max-w-xs text-xs leading-5 text-muted">No accessible task due dates or project deadlines fall on this day.</p>
          </div>}
        </div>
      </aside>
    </div>
  </div>
}
