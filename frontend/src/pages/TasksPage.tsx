import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  FileUp,
  GripVertical,
  LayoutGrid,
  List,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal, StatusPill } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { hasPermission, normalizeRole } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { CustomRole, Priority, Profile, Project, Task, TaskStatus } from '../types'

const columns: { id: TaskStatus; label: string; tone: string }[] = [
  { id: 'todo', label: 'To do', tone: 'bg-slate-400' },
  { id: 'in_progress', label: 'In progress', tone: 'bg-indigo-500' },
  { id: 'review', label: 'In review', tone: 'bg-amber-500' },
  { id: 'completed', label: 'Completed', tone: 'bg-emerald-500' },
]

const emptyForm = {
  title: '',
  description: '',
  project_id: '',
  assigned_to: '',
  assigned_role_id: '',
  priority: 'medium' as Priority,
  status: 'todo' as TaskStatus,
  due_date: '',
}

type TaskComment = {
  id: string
  comment: string
  created_at: string
  author?: { full_name: string }[] | { full_name: string } | null
  mentions?: { mentioned_user_id: string }[]
}
type MentionCandidate = { user_id: string; full_name: string }

function getCommentAuthorName(author: TaskComment['author']) {
  if (!author) return 'Team member'
  return (Array.isArray(author) ? author[0]?.full_name : author.full_name) ?? 'Team member'
}

function formatDueDate(value: string) {
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function TaskPriorityBadge({ priority }: { priority: Priority }) {
  const styles: Record<Priority, { label: string; className: string }> = {
    urgent: {
      label: 'Urgent',
      className: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200',
    },
    high: {
      label: 'High',
      className: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200',
    },
    medium: {
      label: 'Medium',
      className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
    },
    low: {
      label: 'Low',
      className: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300',
    },
  }
  const { label, className } = styles[priority] ?? styles.medium
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${className}`}>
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

export function TasksPage() {
  const { profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const canManage = hasPermission(profile, 'tasks.manage')
  const canCreate = hasPermission(profile, 'tasks.create')
  const canDelete = hasPermission(profile, 'tasks.delete')
  const canAssign = hasPermission(profile, 'tasks.assign')
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [people, setPeople] = useState<Profile[]>([])
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([])
  const [teamMemberships, setTeamMemberships] = useState<{ project_id: string; user_id: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [projectFilter, setProjectFilter] = useState(searchParams.get('project') ?? '')
  const [priorityFilter, setPriorityFilter] = useState<Priority | ''>('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board')
  const [editorOpen, setEditorOpen] = useState(false)
  const [detailTask, setDetailTask] = useState<Task | null>(null)
  const [editing, setEditing] = useState<Task | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [busy, setBusy] = useState(false)
  const [comments, setComments] = useState<TaskComment[]>([])
  const [mentionCandidates, setMentionCandidates] = useState<MentionCandidate[]>([])
  const [selectedMentionIds, setSelectedMentionIds] = useState<string[]>([])
  const [attachments, setAttachments] = useState<{ id: string; file_name: string; file_url: string; created_at: string }[]>([])
  const [newComment, setNewComment] = useState('')
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null)

  const load = useCallback(async () => {
    try {
      const [taskResult, projectResult, profileResult, memberResult, roleResult] = await Promise.all([
        supabase
          .from('tasks')
          .select(
            '*, project:projects(id, project_name), assignee:profiles!tasks_assigned_to_fkey(id, full_name), assigned_role:custom_roles!tasks_assigned_role_id_fkey(id, name), claimant:profiles!tasks_claimed_by_fkey(id, full_name)',
          )
          .order('created_at', { ascending: false }),
        supabase.from('projects').select('*').order('project_name'),
        supabase
          .from('profiles')
          .select('*, custom_role:custom_roles!profiles_custom_role_id_fkey(id, name, description, permissions)')
          .order('full_name'),
        supabase.from('project_members').select('project_id, user_id'),
        supabase.from('custom_roles').select('*').order('name'),
      ])
      const loadError = taskResult.error || projectResult.error || profileResult.error || memberResult.error || roleResult.error
      if (loadError) setError(loadError.message)
      setTasks((taskResult.data ?? []) as Task[])
      setProjects((projectResult.data ?? []) as Project[])
      setPeople((profileResult.data ?? []) as Profile[])
      setTeamMemberships(memberResult.data ?? [])
      setCustomRoles((roleResult.data ?? []) as CustomRole[])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load tasks.')
    } finally {
      setLoading(false)
    }
  }, [])

  // eslint-disable-next-line react/set-state-in-effect -- State is updated after the Supabase requests complete.
  useEffect(() => { void load() }, [load])

  const openNew = () => {
    setEditing(null)
    setForm({ ...emptyForm, project_id: projects[0]?.id ?? '' })
    setEditorOpen(true)
  }

  const openEdit = (task: Task) => {
    setEditing(task)
    setForm({
      title: task.title,
      description: task.description ?? '',
      project_id: task.project_id,
      assigned_to: task.assigned_to ?? '',
      assigned_role_id: task.assigned_role_id ?? '',
      priority: task.priority,
      status: task.status,
      due_date: task.due_date ?? '',
    })
    setEditorOpen(true)
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const assignedRoleId = form.assigned_role_id || null
    const values = {
      ...form,
      title: form.title.trim(),
      description: form.description.trim() || null,
      assigned_to: assignedRoleId ? null : form.assigned_to || null,
      assigned_role_id: assignedRoleId,
      claimed_by: editing?.assigned_role_id === assignedRoleId ? editing.claimed_by : null,
      due_date: form.due_date || null,
    }
    const result = editing
      ? await supabase.from('tasks').update(values).eq('id', editing.id)
      : await supabase.from('tasks').insert({ ...values, created_by: profile?.id })
    if (result.error) setError(result.error.message)
    else {
      setEditorOpen(false)
      setNotice(editing ? 'Task updated.' : 'Task created.')
      await load()
    }
    setBusy(false)
  }

  const updateStatus = async (task: Task, status: TaskStatus) => {
    if (task.status === status) return
    setError('')
    const { error: updateError } = await supabase.from('tasks').update({ status }).eq('id', task.id)
    if (updateError) setError(updateError.message)
    else {
      setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status } : item)))
      setNotice('Task status updated.')
    }
  }

  const claimTask = async (task: Task) => {
    setError('')
    setNotice('')
    const { error: claimError } = await supabase.rpc('claim_role_task', { target_task: task.id })
    if (claimError) setError(claimError.message)
    else {
      setNotice('Task claimed. You can now update its status.')
      await load()
    }
  }

  const remove = async (task: Task) => {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return
    const { data: taskAttachments, error: attachmentQueryError } = await supabase
      .from('attachments')
      .select('file_url')
      .eq('task_id', task.id)
    if (attachmentQueryError) {
      setError(attachmentQueryError.message)
      return
    }
    if (taskAttachments?.length) {
      const { error: storageError } = await supabase.storage
        .from('task-attachments')
        .remove(taskAttachments.map((attachment) => attachment.file_url))
      if (storageError) {
        setError(storageError.message)
        return
      }
    }
    const { error: deleteError } = await supabase.from('tasks').delete().eq('id', task.id)
    if (deleteError) setError(deleteError.message)
    else {
      if (detailTask?.id === task.id) setDetailTask(null)
      setNotice('Task deleted.')
      await load()
    }
  }

  const showDetails = useCallback(async (task: Task) => {
    setDetailTask(task)
    setNewComment('')
    setComments([])
    setAttachments([])
    setMentionCandidates([])
    setSelectedMentionIds([])
    const [commentResult, attachmentResult, mentionResult] = await Promise.all([
      supabase
        .from('comments')
        .select('id, comment, created_at, author:profiles!comments_user_id_fkey(full_name), mentions:comment_mentions(mentioned_user_id)')
        .eq('task_id', task.id)
        .order('created_at'),
      supabase.from('attachments').select('id, file_name, file_url, created_at').eq('task_id', task.id).order('created_at', { ascending: false }),
      supabase.rpc('get_task_mention_candidates', { target_task: task.id }),
    ])
    if (commentResult.error || attachmentResult.error || mentionResult.error) {
      setError(commentResult.error?.message ?? attachmentResult.error?.message ?? mentionResult.error?.message ?? 'Unable to load task details.')
    }
    setComments((commentResult.data ?? []) as TaskComment[])
    setAttachments((attachmentResult.data ?? []) as { id: string; file_name: string; file_url: string; created_at: string }[])
    setMentionCandidates((mentionResult.data ?? []) as MentionCandidate[])
  }, [setAttachments, setComments, setDetailTask, setError, setMentionCandidates, setNewComment, setSelectedMentionIds])

  const taskId = searchParams.get('task')
  useEffect(() => {
    if (loading || !taskId) return
    const task = tasks.find((item) => item.id === taskId)
    // eslint-disable-next-line react/set-state-in-effect -- The route's task query parameter opens the matching task after data loads.
    if (task) void showDetails(task)
  }, [loading, showDetails, taskId, tasks])

  const addComment = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!detailTask || !newComment.trim()) return
    const { error: commentError } = await supabase.rpc('add_task_comment', {
      target_task: detailTask.id,
      comment_text: newComment.trim(),
      mentioned_user_ids: selectedMentionIds,
    })
    if (commentError) setError(commentError.message)
    else {
      setNewComment('')
      setNotice('Comment added.')
      await showDetails(detailTask)
    }
  }

  const uploadAttachment = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!detailTask || !file) return
    if (file.size > 10 * 1024 * 1024) {
      setError('Attachments must be 10 MB or smaller.')
      event.target.value = ''
      return
    }
    setError('')
    const path = `${detailTask.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`
    const { error: uploadError } = await supabase.storage.from('task-attachments').upload(path, file, { upsert: false })
    if (uploadError) {
      setError(uploadError.message)
      event.target.value = ''
      return
    }
    const { error: rowError } = await supabase
      .from('attachments')
      .insert({ task_id: detailTask.id, uploaded_by: profile?.id, file_name: file.name, file_url: path })
    if (rowError) {
      const { error: cleanupError } = await supabase.storage.from('task-attachments').remove([path])
      setError(cleanupError ? `${rowError.message} The uploaded file could not be cleaned up: ${cleanupError.message}` : rowError.message)
      event.target.value = ''
      return
    }
    setNotice('Attachment uploaded.')
    await showDetails(detailTask)
    event.target.value = ''
  }

  const openAttachment = async (path: string) => {
    const { data, error: signedError } = await supabase.storage.from('task-attachments').createSignedUrl(path, 60)
    if (signedError) setError(signedError.message)
    else window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  const assigneeOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const person of people) map.set(person.id, person.full_name)
    for (const task of tasks) {
      if (task.assigned_to && task.assignee?.full_name) map.set(task.assigned_to, task.assignee.full_name)
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [people, tasks])

  const filtered = useMemo(
    () =>
      tasks.filter((task) => {
        if (projectFilter && task.project_id !== projectFilter) return false
        if (priorityFilter && task.priority !== priorityFilter) return false
        if (assigneeFilter === 'unassigned' && (task.assigned_to || task.assigned_role_id)) return false
        if (assigneeFilter.startsWith('role:') && task.assigned_role_id !== assigneeFilter.slice(5)) return false
        if (assigneeFilter && assigneeFilter !== 'unassigned' && !assigneeFilter.startsWith('role:') && task.assigned_to !== assigneeFilter) {
          return false
        }
        return `${task.title} ${task.description ?? ''} ${task.project?.project_name ?? ''} ${task.assignee?.full_name ?? ''} ${task.assigned_role?.name ?? ''}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      }),
    [assigneeFilter, priorityFilter, projectFilter, query, tasks],
  )

  const hasActiveFilters = Boolean(query || projectFilter || priorityFilter || assigneeFilter)

  const clearFilters = () => {
    setQuery('')
    setProjectFilter('')
    setPriorityFilter('')
    setAssigneeFilter('')
    if (searchParams.has('project')) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete('project')
      setSearchParams(nextParams, { replace: true })
    }
  }

  const canMoveTask = (task: Task) =>
    hasPermission(profile, 'tasks.update_status') && (canManage || task.assigned_to === profile?.id || task.claimed_by === profile?.id)

  const dropTask = (event: React.DragEvent<HTMLElement>, status: TaskStatus) => {
    event.preventDefault()
    const droppedId = event.dataTransfer.getData('text/plain')
    const task = tasks.find((item) => item.id === droppedId)
    setDragOverStatus(null)
    setDraggedTaskId(null)
    if (task && canMoveTask(task)) void updateStatus(task, status)
  }

  if (loading) return <Loading label="Loading tasks…" />

  return (
    <div className="space-y-6">
      {/* Header + Segmented View Switcher */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Tasks
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Move tasks across columns or switch to List View; filter by project, priority, or assignee.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Task view mode"
            className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-white/[0.08] dark:bg-[#0A0A0D]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'board'}
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'board'
                  ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05]'
              }`}
            >
              <LayoutGrid size={14} />
              Board (Kanban)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05]'
              }`}
            >
              <List size={14} />
              List View
            </button>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={openNew}
              disabled={!projects.length}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
            >
              <Plus size={16} strokeWidth={2.4} /> New task
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm xl:flex-row xl:items-center dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="Search tasks, projects, and assignees"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, projects, assignees…"
            className={`${inputClass} py-2 pl-9 text-xs`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="sr-only" htmlFor="tasks-project-filter">
            Filter tasks by project
          </label>
          <select
            id="tasks-project-filter"
            className={`${inputClass} min-w-36 flex-1 py-2 text-xs sm:w-44 sm:flex-none`}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">All projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.project_name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="tasks-priority-filter">
            Filter tasks by priority
          </label>
          <select
            id="tasks-priority-filter"
            className={`${inputClass} min-w-32 flex-1 py-2 text-xs sm:w-36 sm:flex-none`}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as Priority | '')}
          >
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <label className="sr-only" htmlFor="tasks-assignee-filter">
            Filter tasks by assignee
          </label>
          <select
            id="tasks-assignee-filter"
            className={`${inputClass} min-w-36 flex-1 py-2 text-xs sm:w-44 sm:flex-none`}
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
          >
            <option value="">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {assigneeOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            {customRoles.map((role) => (
              <option key={role.id} value={`role:${role.id}`}>
                Role: {role.name}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.05]"
            >
              Clear
            </button>
          )}
        </div>

        <p className="shrink-0 text-xs font-medium text-slate-500 xl:pl-1" aria-live="polite">
          <span className="font-semibold text-slate-900 dark:text-white">{filtered.length}</span> of{' '}
          <span className="font-semibold text-slate-900 dark:text-white">{tasks.length}</span>
        </p>
      </div>

      {/* Main View */}
      {!tasks.length ? (
        <EmptyState
          title="No tasks yet"
          description={canCreate ? 'Create a task to give your team a clear next step.' : 'Tasks assigned to you or your role will show up here.'}
          action={
            canCreate && (
              <Button onClick={openNew}>
                <Plus size={16} /> Create a task
              </Button>
            )
          }
        />
      ) : !filtered.length ? (
        <EmptyState
          title="No matching tasks"
          description="Try adjusting your search or filter dropdowns."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : viewMode === 'board' ? (
        <div
          role="region"
          aria-label="Tasks by status"
          className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4"
        >
          {columns.map((column) => {
            const lane = filtered.filter((task) => task.status === column.id)
            return (
              <section
                key={column.id}
                aria-labelledby={`task-column-${column.id}`}
                onDragOver={(event) => {
                  if (draggedTaskId) {
                    event.preventDefault()
                    setDragOverStatus(column.id)
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOverStatus(null)
                }}
                onDrop={(event) => dropTask(event, column.id)}
                className={`w-[min(84vw,340px)] shrink-0 snap-start rounded-2xl border p-3.5 transition-colors sm:w-auto sm:min-w-0 sm:p-4 ${
                  dragOverStatus === column.id
                    ? 'border-indigo-300 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:bg-indigo-950/30'
                    : 'border-slate-200/80 bg-slate-50/90 dark:border-white/[0.08] dark:bg-[#0E0E12]'
                }`}
              >
                <div className="mb-3.5 flex items-center justify-between px-1">
                  <h2 id={`task-column-${column.id}`} className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${column.tone}`} />
                    {column.label}
                  </h2>
                  <span
                    aria-label={`${lane.length} tasks`}
                    className="grid h-6 min-w-6 place-items-center rounded-md border border-slate-200/80 bg-white px-2 text-[11px] font-bold tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-slate-300"
                  >
                    {lane.length}
                  </span>
                </div>

                <div className="min-h-24 space-y-3">
                  {lane.map((task) => {
                    const movable = canMoveTask(task)
                    const assigneeLabel = task.assigned_role?.name ?? task.assignee?.full_name ?? 'Unassigned'
                    const avatarInitials = task.assigned_role?.name
                      ? getInitials(task.assigned_role.name, 'R')
                      : task.assignee?.full_name
                        ? getInitials(task.assignee.full_name, 'U')
                        : 'U'

                    return (
                      <article
                        key={task.id}
                        draggable={movable}
                        onDragStart={(event) => {
                          event.dataTransfer.setData('text/plain', task.id)
                          event.dataTransfer.effectAllowed = 'move'
                          setDraggedTaskId(task.id)
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null)
                          setDragOverStatus(null)
                        }}
                        className={`group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:border-indigo-200 hover:shadow-md dark:border-white/[0.08] dark:bg-[#0A0A0D] ${
                          movable ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${draggedTaskId === task.id ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-1.5">
                            {movable && (
                              <GripVertical
                                size={14}
                                aria-hidden="true"
                                className="mt-0.5 shrink-0 text-slate-300 transition group-hover:text-slate-500"
                              />
                            )}
                            <button
                              aria-label={`Open ${task.title} details`}
                              onClick={() => showDetails(task)}
                              className="min-w-0 break-words text-left text-sm font-semibold leading-5 text-slate-900 dark:text-white transition hover:text-indigo-600 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:text-white dark:hover:text-indigo-300"
                            >
                              {task.title}
                            </button>
                          </div>

                          {(canManage || canDelete) && (
                            <div className="flex shrink-0 gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                              {canManage && (
                                <button
                                  aria-label={`Edit ${task.title}`}
                                  onClick={() => openEdit(task)}
                                  className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                                >
                                  <Pencil size={13} />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  aria-label={`Delete ${task.title}`}
                                  onClick={() => remove(task)}
                                  className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Project tag pill */}
                        <div className="mt-2.5">
                          <span className="inline-flex max-w-full items-center truncate rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                            {task.project?.project_name ?? 'Project'}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <TaskPriorityBadge priority={task.priority} />
                          {task.due_date && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              <CalendarDays aria-hidden="true" size={12} className="text-slate-400" />
                              {formatDueDate(task.due_date)}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-white/[0.08]">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[9px] font-bold ${
                                task.assignee?.full_name || task.assigned_role?.name
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                                  : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-400'
                              }`}
                            >
                              {avatarInitials}
                            </span>
                            <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                              {assigneeLabel}
                              {task.claimant ? ` · ${task.claimant.full_name}` : ''}
                            </span>
                          </div>
                          <button
                            aria-label={`View comments and files for ${task.title}`}
                            onClick={() => showDetails(task)}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                          >
                            <MessageCircle size={14} />
                          </button>
                        </div>

                        {task.assigned_role_id &&
                          task.assigned_role_id === profile?.custom_role_id &&
                          !task.claimed_by &&
                          hasPermission(profile, 'tasks.claim') && (
                            <Button className="mt-2.5 w-full py-1.5 text-xs" onClick={() => claimTask(task)}>
                              Claim task
                            </Button>
                          )}

                        {movable && (
                          <div className="mt-2.5">
                            <select
                              aria-label={`Update status for ${task.title}`}
                              value={task.status}
                              onChange={(event) => updateStatus(task, event.target.value as TaskStatus)}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200"
                            >
                              <option value="todo">To do</option>
                              <option value="in_progress">In progress</option>
                              <option value="review">In review</option>
                              <option value="completed">Completed</option>
                            </select>
                          </div>
                        )}
                      </article>
                    )
                  })}
                  {lane.length === 0 && (
                    <p className="rounded-xl border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-400 dark:border-white/[0.08]">
                      No tasks in this stage
                    </p>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        /* List View */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                <tr>
                  <th className="px-5 py-3.5">Task</th>
                  <th className="px-4 py-3.5">Project</th>
                  <th className="px-4 py-3.5">Priority</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Assignee</th>
                  <th className="px-4 py-3.5">Due date</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                {filtered.map((task) => {
                  const movable = canMoveTask(task)
                  const assigneeLabel = task.assigned_role?.name ?? task.assignee?.full_name ?? 'Unassigned'
                  const avatarInitials = task.assigned_role?.name
                    ? getInitials(task.assigned_role.name, 'R')
                    : task.assignee?.full_name
                      ? getInitials(task.assignee.full_name, 'U')
                      : 'U'

                  return (
                    <tr key={task.id} className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.05]">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => showDetails(task)}
                          className="text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:text-white"
                        >
                          {task.title}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                          {task.project?.project_name ?? 'Project'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <TaskPriorityBadge priority={task.priority} />
                      </td>
                      <td className="px-4 py-3.5">
                        {movable ? (
                          <select
                            aria-label={`Update status for ${task.title}`}
                            value={task.status}
                            onChange={(event) => updateStatus(task, event.target.value as TaskStatus)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200"
                          >
                            <option value="todo">To do</option>
                            <option value="in_progress">In progress</option>
                            <option value="review">In review</option>
                            <option value="completed">Completed</option>
                          </select>
                        ) : (
                          <StatusPill status={task.status} />
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-[9px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                            {avatarInitials}
                          </span>
                          <span className="max-w-36 truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                            {assigneeLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                        {task.due_date ? (
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays size={13} className="text-slate-400" />
                            {formatDueDate(task.due_date)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {task.assigned_role_id &&
                            task.assigned_role_id === profile?.custom_role_id &&
                            !task.claimed_by &&
                            hasPermission(profile, 'tasks.claim') && (
                              <button
                                type="button"
                                onClick={() => claimTask(task)}
                                className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
                              >
                                Claim
                              </button>
                            )}
                          <button
                            aria-label={`View comments and files for ${task.title}`}
                            onClick={() => showDetails(task)}
                            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                          >
                            <MessageCircle size={15} />
                          </button>
                          {canManage && (
                            <button
                              aria-label={`Edit ${task.title}`}
                              onClick={() => openEdit(task)}
                              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                            >
                              <Pencil size={15} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              aria-label={`Delete ${task.title}`}
                              onClick={() => remove(task)}
                              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editorOpen && (
        <Modal title={editing ? 'Edit task' : 'Create a task'} onClose={() => setEditorOpen(false)} size="max-w-2xl">
          <form className="space-y-3" onSubmit={save}>
            {error && <ErrorBanner message={error} />}
            <Field label="Task title">
              <input
                required
                maxLength={160}
                className={inputClass}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="What needs to get done?"
              />
            </Field>
            <Field label="Description">
              <textarea
                rows={3}
                maxLength={3000}
                className={inputClass}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Add helpful context for the assignee…"
              />
            </Field>
            <Field label="Project">
              <select
                required
                className={inputClass}
                value={form.project_id}
                onChange={(e) => setForm({ ...form, project_id: e.target.value })}
              >
                <option value="">Select a project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.project_name}
                  </option>
                ))}
              </select>
            </Field>
            {canAssign && (
              <>
                <Field label="Assign to member">
                  <select
                    className={inputClass}
                    value={form.assigned_to}
                    onChange={(e) => setForm({ ...form, assigned_to: e.target.value, assigned_role_id: '' })}
                  >
                    <option value="">Unassigned</option>
                    {people
                      .filter(
                        (person) =>
                          (normalizeRole(person.role) === 'developer' || person.custom_role_id) &&
                          hasPermission(person, 'tasks.update_status') &&
                          teamMemberships.some((member) => member.project_id === form.project_id && member.user_id === person.id),
                      )
                      .map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.full_name}
                          {person.custom_role?.name ? ` · ${person.custom_role.name}` : ''}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Or assign to a role queue">
                  <select
                    className={inputClass}
                    value={form.assigned_role_id}
                    onChange={(e) => setForm({ ...form, assigned_to: '', assigned_role_id: e.target.value })}
                  >
                    <option value="">No role queue</option>
                    {customRoles
                      .filter((role) => (role.permissions ?? []).includes('tasks.claim') && (role.permissions ?? []).includes('tasks.update_status'))
                      .map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Priority">
                <select
                  className={inputClass}
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </Field>
              <Field label="Status">
                <select
                  className={inputClass}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                >
                  {columns.map((column) => (
                    <option key={column.id} value={column.id}>
                      {column.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Due date">
              <input
                type="date"
                className={inputClass}
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create task'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {detailTask && (
        <Modal
          title={detailTask.title}
          onClose={() => {
            setDetailTask(null)
            if (searchParams.has('task')) {
              const nextParams = new URLSearchParams(searchParams)
              nextParams.delete('task')
              setSearchParams(nextParams, { replace: true })
            }
          }}
          size="max-w-2xl"
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <StatusPill status={detailTask.status} />
            <TaskPriorityBadge priority={detailTask.priority} />
            <span className="text-xs text-muted">{detailTask.project?.project_name}</span>
          </div>
          <p className="mb-5 whitespace-pre-wrap text-sm leading-6 text-muted">
            {detailTask.description || 'No description provided.'}
          </p>
          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} />
            </div>
          )}
          <div className="grid gap-6 md:grid-cols-2">
            <section>
              <h3 className="mb-3 text-sm font-bold text-ink">
                Comments <span className="font-normal text-muted">({comments.length})</span>
              </h3>
              <div className="max-h-48 space-y-3 overflow-y-auto">
                {comments.map((comment) => (
                  <div key={comment.id} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-ink">
                      {getCommentAuthorName(comment.author)}{' '}
                      <span className="ml-1 font-normal text-muted">{new Date(comment.created_at).toLocaleDateString()}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{comment.comment}</p>
                    {Boolean(comment.mentions?.length) && (
                      <p className="mt-2 text-[11px] font-medium text-brand">
                        Mentioned:{' '}
                        {comment.mentions
                          ?.map(
                            (mention) =>
                              mentionCandidates.find((candidate) => candidate.user_id === mention.mentioned_user_id)?.full_name ??
                              'Team member',
                          )
                          .join(', ')}
                      </p>
                    )}
                  </div>
                ))}
                {!comments.length && <p className="text-sm text-muted">No comments yet.</p>}
              </div>
              {hasPermission(profile, 'comments.create') && (
                <form onSubmit={addComment} className="mt-3 space-y-2">
                  <textarea
                    rows={2}
                    maxLength={2000}
                    className={inputClass}
                    placeholder="Add a comment…"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                  />
                  {mentionCandidates.length > 0 && (
                    <details className="rounded-xl border border-slate-200 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-600">
                        Mention teammates{selectedMentionIds.length ? ` (${selectedMentionIds.length} selected)` : ''}
                      </summary>
                      <div className="mt-2 max-h-28 space-y-2 overflow-y-auto">
                        {mentionCandidates.map((candidate) => (
                          <label key={candidate.user_id} className="flex items-center gap-2 text-xs text-slate-600">
                            <input
                              type="checkbox"
                              checked={selectedMentionIds.includes(candidate.user_id)}
                              onChange={(event) =>
                                setSelectedMentionIds((current) =>
                                  event.target.checked
                                    ? [...current, candidate.user_id]
                                    : current.filter((id) => id !== candidate.user_id),
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 accent-brand"
                            />
                            {candidate.full_name}
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                  <Button className="w-full" disabled={!newComment.trim()}>
                    <Check size={15} /> Add comment
                  </Button>
                </form>
              )}
            </section>
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">Attachments</h3>
                {hasPermission(profile, 'attachments.upload') && (
                  <label className="cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50" title="Upload attachment">
                    <FileUp size={16} />
                    <input type="file" className="sr-only" onChange={uploadAttachment} />
                  </label>
                )}
              </div>
              <div className="space-y-2">
                {attachments.map((attachment) => (
                  <button
                    key={attachment.id}
                    onClick={() => openAttachment(attachment.file_url)}
                    className="flex w-full items-center gap-2 rounded-xl bg-slate-50 p-3 text-left text-sm font-medium text-brand hover:bg-brand-pale"
                  >
                    {attachment.file_name}
                  </button>
                ))}
                {!attachments.length && <p className="text-sm text-muted">No files attached. Max file size: 10 MB.</p>}
              </div>
            </section>
          </div>
        </Modal>
      )}
    </div>
  )
}
