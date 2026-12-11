import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  FolderKanban,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { hasPermission, normalizeRole } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { Priority, Profile, Project, ProjectStatus } from '../types'

const blankProject = {
  project_name: '',
  description: '',
  manager_id: '',
  start_date: '',
  deadline: '',
  status: 'planning' as ProjectStatus,
}

type ProjectTaskSummary = {
  id: string
  project_id: string
  status: string
  priority: Priority
  assignee?: { id: string; full_name: string }[] | { id: string; full_name: string } | null
}

type ProjectStatusFilter = 'all' | 'planning' | 'active' | 'completed'

const STATUS_FILTERS: { id: ProjectStatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'planning', label: 'Planning' },
  { id: 'active', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
]

function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const styles: Record<ProjectStatus, { label: string; className: string }> = {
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
      className: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300',
    },
  }
  const { label, className } = styles[status] ?? styles.planning
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${className}`}>
      {label}
    </span>
  )
}

function ProjectPriorityPill({ priority }: { priority: Priority | 'standard' }) {
  const config: Record<Priority | 'standard', { label: string; className: string }> = {
    urgent: { label: 'Urgent', className: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200' },
    high: { label: 'High', className: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200' },
    medium: { label: 'Medium', className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200' },
    low: { label: 'Low', className: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300' },
    standard: { label: 'Standard', className: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300' },
  }
  const { label, className } = config[priority]
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${className}`}>
      {label}
    </span>
  )
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'M'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function formatProjectDeadline(value: string, options: Intl.DateTimeFormatOptions) {
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, options)
}

function getHighestPriority(projectTasks: ProjectTaskSummary[]): Priority | 'standard' {
  const openTasks = projectTasks.filter((task) => task.status !== 'completed')
  const source = openTasks.length ? openTasks : projectTasks
  if (!source.length) return 'standard'
  const rank: Record<Priority, number> = { urgent: 4, high: 3, medium: 2, low: 1 }
  return source.reduce<Priority>((best, task) => (rank[task.priority] > rank[best] ? task.priority : best), 'low')
}

function ProjectActionMenu({
  projectName,
  onEdit,
  onDelete,
}: {
  projectName: string
  onEdit: () => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Actions for ${projectName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        onBlur={(event) => {
          if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node | null)) {
            setOpen(false)
          }
        }}
        className="grid h-8 w-8 place-items-center rounded-lg border border-transparent text-slate-400 transition hover:border-slate-200 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 data-[open=true]:opacity-100 dark:hover:border-slate-700 dark:hover:bg-white/[0.05] dark:hover:text-slate-200"
        data-open={open}
      >
        <MoreHorizontal size={16} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-20 w-36 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-white/[0.08] dark:bg-[#0A0A0D]"
        >
          <button
            type="button"
            role="menuitem"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setOpen(false)
              onEdit()
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:text-white dark:hover:bg-white/[0.05]"
          >
            <Pencil size={13} />
            Edit project
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setOpen(false)
              onDelete()
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
          >
            <Trash2 size={13} />
            Delete
          </button>
        </div>
      )}
    </div>
  )
}

export function ProjectsPage() {
  const { profile } = useAuth()
  const isAdmin = normalizeRole(profile?.role) === 'admin'
  const [projects, setProjects] = useState<Project[]>([])
  const [projectTasks, setProjectTasks] = useState<ProjectTaskSummary[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProjectStatusFilter>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const [form, setForm] = useState(blankProject)
  const [selectedMembers, setSelectedMembers] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [projectResult, taskResult, profileResult] = await Promise.all([
      supabase
        .from('projects')
        .select('*, manager:profiles!projects_manager_id_fkey(id, full_name, email)')
        .order('created_at', { ascending: false }),
      supabase
        .from('tasks')
        .select('id, project_id, status, priority, assignee:profiles!tasks_assigned_to_fkey(id, full_name)'),
      isAdmin
        ? supabase
            .from('profiles')
            .select('*, custom_role:custom_roles!profiles_custom_role_id_fkey(id, name, description, permissions)')
            .order('full_name')
        : Promise.resolve({ data: [], error: null }),
    ])
    if (projectResult.error || profileResult.error) {
      setError(projectResult.error?.message ?? profileResult.error?.message ?? 'Unable to load projects.')
    }
    setProjects((projectResult.data ?? []) as Project[])
    if (!taskResult.error) {
      setProjectTasks((taskResult.data ?? []) as ProjectTaskSummary[])
    }
    setProfiles((profileResult.data ?? []) as Profile[])
    setLoading(false)
  }, [isAdmin])

  // eslint-disable-next-line react/set-state-in-effect -- State is updated after the Supabase request completes.
  useEffect(() => { load().catch((loadError: Error) => { setError(loadError.message); setLoading(false) }) }, [load])

  const openNew = () => {
    setEditing(null)
    setSelectedMembers([])
    setForm({ ...blankProject, manager_id: '' })
    setModal(true)
  }

  const openEdit = async (project: Project) => {
    setEditing(project)
    setForm({
      project_name: project.project_name,
      description: project.description ?? '',
      manager_id: project.manager_id,
      start_date: project.start_date ?? '',
      deadline: project.deadline ?? '',
      status: project.status,
    })
    const { data, error: memberError } = await supabase.from('project_members').select('user_id').eq('project_id', project.id)
    if (memberError) setError(memberError.message)
    setSelectedMembers(
      (data ?? [])
        .map((member) => member.user_id)
        .filter((userId) =>
          profiles.some(
            (person) =>
              person.id === userId && (normalizeRole(person.role) === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view'),
          ),
        ),
    )
    setModal(true)
  }

  const syncMembers = async (projectId: string) => {
    const { data, error: memberError } = await supabase.from('project_members').select('user_id').eq('project_id', projectId)
    if (memberError) return memberError
    const currentIds = (data ?? []).map((member) => member.user_id)
    const removed = currentIds.filter(
      (userId) =>
        profiles.some(
          (person) =>
            person.id === userId && (normalizeRole(person.role) === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view'),
        ) && !selectedMembers.includes(userId),
    )
    const added = selectedMembers.filter((userId) => !currentIds.includes(userId)).map((user_id) => ({ project_id: projectId, user_id }))
    if (removed.length) {
      const { error: deleteError } = await supabase.from('project_members').delete().eq('project_id', projectId).in('user_id', removed)
      if (deleteError) return deleteError
    }
    if (added.length) {
      const { error: insertError } = await supabase.from('project_members').insert(added)
      if (insertError) return insertError
    }
    return null
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const values = {
      ...form,
      project_name: form.project_name.trim(),
      description: form.description.trim() || null,
      start_date: form.start_date || null,
      deadline: form.deadline || null,
    }
    const result = editing
      ? await supabase.from('projects').update(values).eq('id', editing.id).select('id').single()
      : await supabase.from('projects').insert({ ...values, created_by: profile?.id }).select('id').single()
    if (result.error) setError(result.error.message)
    else {
      const memberError = await syncMembers(result.data.id)
      if (memberError) setError(memberError.message)
      else {
        setModal(false)
        setNotice(editing ? 'Project updated.' : 'Project created.')
        await load()
      }
    }
    setBusy(false)
  }

  const remove = async (project: Project) => {
    if (!window.confirm(`Delete “${project.project_name}” and its associated tasks? This cannot be undone.`)) return
    const { data: tasksToDelete, error: taskQueryError } = await supabase.from('tasks').select('id').eq('project_id', project.id)
    if (taskQueryError) {
      setError(taskQueryError.message)
      return
    }
    if (tasksToDelete?.length) {
      const { data: projectAttachments, error: attachmentQueryError } = await supabase
        .from('attachments')
        .select('file_url')
        .in(
          'task_id',
          tasksToDelete.map((task) => task.id),
        )
      if (attachmentQueryError) {
        setError(attachmentQueryError.message)
        return
      }
      if (projectAttachments?.length) {
        const { error: storageError } = await supabase.storage
          .from('task-attachments')
          .remove(projectAttachments.map((attachment) => attachment.file_url))
        if (storageError) {
          setError(storageError.message)
          return
        }
      }
    }
    const { error: deleteError } = await supabase.from('projects').delete().eq('id', project.id)
    if (deleteError) setError(deleteError.message)
    else {
      setNotice('Project deleted.')
      await load()
    }
  }

  const projectMetaById = useMemo(() => {
    const map = new Map<string, { total: number; done: number; percent: number; priority: Priority | 'standard'; members: string[] }>()
    for (const project of projects) {
      const tasksForProject = projectTasks.filter((task) => task.project_id === project.id)
      const done = tasksForProject.filter((task) => task.status === 'completed').length
      const percent = tasksForProject.length ? Math.round((done / tasksForProject.length) * 100) : 0
      const assigneeNames = tasksForProject
        .map((task) => {
          if (!task.assignee) return null
          return Array.isArray(task.assignee) ? task.assignee[0]?.full_name : task.assignee.full_name
        })
        .filter((name): name is string => Boolean(name))
      const members = Array.from(new Set([...(project.manager?.full_name ? [project.manager.full_name] : []), ...assigneeNames]))
      map.set(project.id, {
        total: tasksForProject.length,
        done,
        percent,
        priority: getHighestPriority(tasksForProject),
        members,
      })
    }
    return map
  }, [projects, projectTasks])

  const statusCounts = useMemo(
    () => ({
      all: projects.length,
      planning: projects.filter((project) => project.status === 'planning').length,
      active: projects.filter((project) => project.status === 'active').length,
      completed: projects.filter((project) => project.status === 'completed').length,
    }),
    [projects],
  )

  const visible = useMemo(
    () =>
      projects.filter((project) => {
        const matchesStatus = statusFilter === 'all' || project.status === statusFilter
        const matchesQuery = `${project.project_name} ${project.description ?? ''} ${project.manager?.full_name ?? ''}`
          .toLowerCase()
          .includes(query.toLowerCase())
        return matchesStatus && matchesQuery
      }),
    [projects, query, statusFilter],
  )

  if (loading) return <Loading label="Loading projects…" />

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Projects
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Plan, track, and deliver work together.</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 sm:self-auto dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
          >
            <Plus size={16} strokeWidth={2.4} /> New project
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Filter & View Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        <div role="group" aria-label="Filter projects by status" className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter.id
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(filter.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${
                  active
                    ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                }`}
              >
                {filter.label}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-[#050507]' : 'bg-slate-100 text-slate-500 dark:bg-[#0E0E12] dark:text-slate-400'
                  }`}
                >
                  {statusCounts[filter.id]}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search projects"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects…"
              className={`${inputClass} py-2 pl-9 text-xs`}
            />
          </div>

          <div
            role="group"
            aria-label="Project layout view"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-white/[0.08] dark:bg-[#0E0E12]"
          >
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`grid h-7 w-8 place-items-center rounded-lg transition ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 dark:text-white shadow-xs dark:bg-[#0A0A0D] dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`grid h-7 w-8 place-items-center rounded-lg transition ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 dark:text-white shadow-xs dark:bg-[#0A0A0D] dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <List size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Empty / Content */}
      {visible.length === 0 ? (
        <EmptyState
          title={query || statusFilter !== 'all' ? 'No matching projects' : 'No projects yet'}
          description={
            query || statusFilter !== 'all'
              ? 'Try another search phrase or status filter.'
              : 'Projects that you can access will appear here.'
          }
          action={
            query || statusFilter !== 'all' ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('')
                  setStatusFilter('all')
                }}
              >
                Reset filters
              </Button>
            ) : isAdmin ? (
              <Button onClick={openNew}>
                <Plus size={16} /> Create a project
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((project, index) => {
            const meta = projectMetaById.get(project.id) ?? { total: 0, done: 0, percent: 0, priority: 'standard' as const, members: [] }
            const iconTones = [
              'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
              'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
              'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
            ]

            return (
              <article
                key={project.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md sm:p-6 dark:border-white/[0.08] dark:bg-[#0A0A0D]"
              >
                {/* Subtle top progress bar */}
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-slate-100 dark:bg-[#0E0E12]">
                  <div
                    className={`h-full transition-all duration-300 ${
                      meta.percent === 100
                        ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
                        : 'bg-gradient-to-r from-indigo-600 to-blue-500'
                    }`}
                    style={{ width: `${meta.percent}%` }}
                  />
                </div>

                <div className="flex items-start justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTones[index % 3]}`}>
                      <FolderKanban size={19} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ProjectStatusBadge status={project.status} />
                      <ProjectPriorityPill priority={meta.priority} />
                    </div>
                  </div>
                  {isAdmin && (
                    <ProjectActionMenu
                      projectName={project.project_name}
                      onEdit={() => openEdit(project)}
                      onDelete={() => remove(project)}
                    />
                  )}
                </div>

                <h2 className="mt-4 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  {project.project_name}
                </h2>
                <p className="mt-1.5 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500 dark:text-slate-400">
                  {project.description || 'No project description provided.'}
                </p>

                {/* Progress summary */}
                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      {meta.done} of {meta.total} tasks completed
                    </span>
                    <span className="font-bold tabular-nums text-slate-900 dark:text-white">{meta.percent}%</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                  {/* Team avatar stack */}
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-1.5">
                      {(meta.members.length ? meta.members : ['Member']).slice(0, 3).map((memberName) => (
                        <span
                          key={memberName}
                          title={memberName}
                          className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-indigo-100 text-[10px] font-bold text-indigo-800 dark:border-white/[0.08] dark:bg-indigo-950 dark:text-indigo-200"
                        >
                          {getInitials(memberName)}
                        </span>
                      ))}
                      {meta.members.length > 3 && (
                        <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-bold text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                          +{meta.members.length - 3}
                        </span>
                      )}
                    </div>
                    <span className="max-w-32 truncate font-medium text-slate-600 dark:text-slate-300">
                      {project.manager?.full_name ?? 'No manager'}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1.5 font-medium">
                    {project.deadline ? (
                      <>
                        <CalendarDays size={14} className="text-slate-400" />
                        Due{' '}
                        {formatProjectDeadline(project.deadline, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </>
                    ) : (
                      <>
                        <Users size={14} className="text-slate-400" />
                        Team project
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-1">
                  <Link
                    to={`/tasks?project=${project.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-300"
                  >
                    View project tasks <ArrowRight size={13} />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
            {visible.map((project, index) => {
              const meta = projectMetaById.get(project.id) ?? { total: 0, done: 0, percent: 0, priority: 'standard' as const, members: [] }
              const iconTones = [
                'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
                'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
                'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
              ]

              return (
                <div
                  key={project.id}
                  className="group flex flex-col gap-4 p-4 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:hover:bg-white/[0.05]"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center">
                    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTones[index % 3]}`}>
                      <FolderKanban size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/tasks?project=${project.id}`}
                          className="truncate text-sm font-bold text-slate-900 dark:text-white hover:text-indigo-600 dark:text-white"
                        >
                          {project.project_name}
                        </Link>
                        <ProjectStatusBadge status={project.status} />
                        <ProjectPriorityPill priority={meta.priority} />
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                        {project.description || 'No project description provided.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 sm:shrink-0">
                    <div className="w-32">
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-slate-500">{meta.done}/{meta.total}</span>
                        <span className="font-bold tabular-nums text-slate-900 dark:text-white">{meta.percent}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-[#0E0E12]">
                        <div
                          className={`h-full rounded-full ${
                            meta.percent === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${meta.percent}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex -space-x-1.5">
                      {(meta.members.length ? meta.members : ['Member']).slice(0, 3).map((memberName) => (
                        <span
                          key={memberName}
                          title={memberName}
                          className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-indigo-100 text-[10px] font-bold text-indigo-800 dark:border-white/[0.08] dark:bg-indigo-950 dark:text-indigo-200"
                        >
                          {getInitials(memberName)}
                        </span>
                      ))}
                    </div>

                    <div className="hidden min-w-28 items-center gap-1.5 text-xs text-slate-500 md:inline-flex">
                      <CalendarDays size={13} className="text-slate-400" />
                      {project.deadline
                        ? formatProjectDeadline(project.deadline, { month: 'short', day: 'numeric' })
                        : 'No deadline'}
                    </div>

                    <div className="flex items-center gap-1">
                      <Link
                        to={`/tasks?project=${project.id}`}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
                      >
                        Tasks →
                      </Link>
                      {isAdmin && (
                        <ProjectActionMenu
                          projectName={project.project_name}
                          onEdit={() => openEdit(project)}
                          onDelete={() => remove(project)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {modal && (
        <Modal title={editing ? 'Edit project' : 'Create a project'} onClose={() => setModal(false)}>
          <form className="space-y-4" onSubmit={save}>
            {error && <ErrorBanner message={error} />}
            <Field label="Project name">
              <input
                required
                maxLength={120}
                className={inputClass}
                value={form.project_name}
                onChange={(e) => setForm({ ...form, project_name: e.target.value })}
                placeholder="e.g. Website redesign"
              />
            </Field>
            <Field label="Description">
              <textarea
                rows={3}
                maxLength={2000}
                className={inputClass}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What is this project about?"
              />
            </Field>
            <Field label="Project manager">
              <select
                required
                className={inputClass}
                value={form.manager_id}
                onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
              >
                <option value="">Select a manager</option>
                {profiles
                  .filter((person) => normalizeRole(person.role) === 'manager')
                  .map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.full_name} · {person.email}
                    </option>
                  ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date">
                <input
                  type="date"
                  className={inputClass}
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                />
              </Field>
              <Field label="Deadline">
                <input
                  type="date"
                  className={inputClass}
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Project members">
              <div className="max-h-36 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                {profiles
                  .filter((person) => (normalizeRole(person.role) === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view'))
                  .map((person) => (
                    <label key={person.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={selectedMembers.includes(person.id)}
                        onChange={(event) =>
                          setSelectedMembers((current) =>
                            event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id),
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-brand"
                      />
                      {person.full_name}
                      <span className="text-xs text-muted">{person.custom_role?.name ?? person.email}</span>
                    </label>
                  ))}
                {profiles.filter((person) => (normalizeRole(person.role) === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view'))
                  .length === 0 && <p className="text-xs text-muted">No eligible project members found.</p>}
              </div>
            </Field>
            <Field label="Status">
              <select
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On hold</option>
                <option value="completed">Completed</option>
              </select>
            </Field>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModal(false)}>
                Cancel
              </Button>
              <Button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create project'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
