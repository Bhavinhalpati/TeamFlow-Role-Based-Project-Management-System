import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, FolderKanban, Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal, StatusPill } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { hasPermission } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { Profile, Project, ProjectStatus } from '../types'

const blankProject = { project_name: '', description: '', manager_id: '', start_date: '', deadline: '', status: 'planning' as ProjectStatus }

export function ProjectsPage() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [projects, setProjects] = useState<Project[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const [form, setForm] = useState(blankProject)
  const [selectedMembers, setSelectedMembers] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [projectResult, profileResult] = await Promise.all([
      supabase.from('projects').select('*, manager:profiles!projects_manager_id_fkey(id, full_name, email)').order('created_at', { ascending: false }),
      isAdmin ? supabase.from('profiles').select('*, custom_role:custom_roles!profiles_custom_role_id_fkey(id, name, description, permissions)').order('full_name') : Promise.resolve({ data: [], error: null }),
    ])
    if (projectResult.error || profileResult.error) setError(projectResult.error?.message ?? profileResult.error?.message ?? 'Unable to load projects.')
    setProjects((projectResult.data ?? []) as Project[])
    setProfiles((profileResult.data ?? []) as Profile[])
    setLoading(false)
  }, [isAdmin])

  useEffect(() => { load().catch((loadError: Error) => { setError(loadError.message); setLoading(false) }) }, [load])

  const openNew = () => { setEditing(null); setSelectedMembers([]); setForm({ ...blankProject, manager_id: '' }); setModal(true) }
  const openEdit = async (project: Project) => {
    setEditing(project)
    setForm({ project_name: project.project_name, description: project.description ?? '', manager_id: project.manager_id, start_date: project.start_date ?? '', deadline: project.deadline ?? '', status: project.status })
    const { data, error: memberError } = await supabase.from('project_members').select('user_id').eq('project_id', project.id)
    if (memberError) setError(memberError.message)
    setSelectedMembers((data ?? []).map((member) => member.user_id).filter((userId) => profiles.some((person) => person.id === userId && (person.role === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view'))))
    setModal(true)
  }
  const syncMembers = async (projectId: string) => {
    const { data, error: memberError } = await supabase.from('project_members').select('user_id').eq('project_id', projectId)
    if (memberError) return memberError
    const currentIds = (data ?? []).map((member) => member.user_id)
    const removed = currentIds.filter((userId) => profiles.some((person) => person.id === userId && (person.role === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view')) && !selectedMembers.includes(userId))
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
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    const values = { ...form, project_name: form.project_name.trim(), description: form.description.trim() || null, start_date: form.start_date || null, deadline: form.deadline || null }
    const result = editing
      ? await supabase.from('projects').update(values).eq('id', editing.id).select('id').single()
      : await supabase.from('projects').insert({ ...values, created_by: profile?.id }).select('id').single()
    if (result.error) setError(result.error.message)
    else {
      const memberError = await syncMembers(result.data.id)
      if (memberError) setError(memberError.message)
      else { setModal(false); setNotice(editing ? 'Project updated.' : 'Project created.'); await load() }
    }
    setBusy(false)
  }
  const remove = async (project: Project) => {
    if (!window.confirm(`Delete “${project.project_name}” and its associated tasks? This cannot be undone.`)) return
    const { data: projectTasks, error: taskQueryError } = await supabase.from('tasks').select('id').eq('project_id', project.id)
    if (taskQueryError) { setError(taskQueryError.message); return }
    if (projectTasks?.length) {
      const { data: projectAttachments, error: attachmentQueryError } = await supabase.from('attachments').select('file_url').in('task_id', projectTasks.map((task) => task.id))
      if (attachmentQueryError) { setError(attachmentQueryError.message); return }
      if (projectAttachments?.length) {
        const { error: storageError } = await supabase.storage.from('task-attachments').remove(projectAttachments.map((attachment) => attachment.file_url))
        if (storageError) { setError(storageError.message); return }
      }
    }
    const { error: deleteError } = await supabase.from('projects').delete().eq('id', project.id)
    if (deleteError) setError(deleteError.message)
    else { setNotice('Project deleted.'); await load() }
  }
  const visible = projects.filter((project) => `${project.project_name} ${project.description ?? ''} ${project.manager?.full_name ?? ''}`.toLowerCase().includes(query.toLowerCase()))

  if (loading) return <Loading label="Loading projects…" />
  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-brand">Workspace</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Projects</h1><p className="mt-2 text-sm text-muted">Plan, track, and deliver work together.</p></div>{isAdmin && <Button onClick={openNew}><Plus size={17} /> New project</Button>}</div>
    {error && <ErrorBanner message={error} />}
    {notice && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-muted"><span className="font-semibold text-ink">{visible.length}</span> projects</p><div className="relative w-full sm:max-w-xs"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects…" className={`${inputClass} pl-9`} /></div></div>
    {visible.length === 0 ? <EmptyState title={query ? 'No matching projects' : 'No projects yet'} description={query ? 'Try another search phrase.' : 'Projects that you can access will appear here.'} action={isAdmin ? <Button onClick={openNew}><Plus size={16} /> Create a project</Button> : undefined} /> :
      <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{visible.map((project, index) => <article key={project.id} className="group rounded-2xl border border-slate-100 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
        <div className="flex items-start justify-between"><div className={`grid h-11 w-11 place-items-center rounded-xl ${['bg-indigo-50 text-indigo-600', 'bg-emerald-50 text-emerald-600', 'bg-amber-50 text-amber-600'][index % 3]}`}><FolderKanban size={20} /></div><div className="flex items-center gap-2"><StatusPill status={project.status} />{isAdmin && <div className="flex"><button aria-label={`Edit ${project.project_name}`} onClick={() => openEdit(project)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand"><Pencil size={15} /></button><button aria-label={`Delete ${project.project_name}`} onClick={() => remove(project)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></button></div>}</div></div>
        <h2 className="mt-5 text-lg font-bold text-ink">{project.project_name}</h2><p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-muted">{project.description || 'No project description provided.'}</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-muted">
          <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-100 font-bold text-indigo-700">{project.manager?.full_name?.slice(0, 1) ?? 'M'}</span><span>{project.manager?.full_name ?? 'No manager assigned'}</span></div>
          <div className="flex items-center gap-1.5">{project.deadline ? <><CalendarDays size={14} /> Due {new Date(`${project.deadline}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</> : <><Users size={14} /> Team project</>}</div>
        </div>
        <div className="mt-4"><Link to={`/tasks?project=${project.id}`} className="text-sm font-semibold text-brand hover:underline">View project tasks →</Link></div>
      </article>)}</div>}
    {modal && <Modal title={editing ? 'Edit project' : 'Create a project'} onClose={() => setModal(false)}>
      <form className="space-y-4" onSubmit={save}>
        {error && <ErrorBanner message={error} />}
        <Field label="Project name"><input required maxLength={120} className={inputClass} value={form.project_name} onChange={(e) => setForm({ ...form, project_name: e.target.value })} placeholder="e.g. Website redesign" /></Field>
        <Field label="Description"><textarea rows={3} maxLength={2000} className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is this project about?" /></Field>
        <Field label="Project manager"><select required className={inputClass} value={form.manager_id} onChange={(e) => setForm({ ...form, manager_id: e.target.value })}><option value="">Select a manager</option>{profiles.filter((person) => person.role === 'manager').map((person) => <option key={person.id} value={person.id}>{person.full_name} · {person.email}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Start date"><input type="date" className={inputClass} value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></Field><Field label="Deadline"><input type="date" className={inputClass} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field></div>
        <Field label="Project members"><div className="max-h-36 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">{profiles.filter((person) => (person.role === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view')).map((person) => <label key={person.id} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={selectedMembers.includes(person.id)} onChange={(event) => setSelectedMembers((current) => event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id))} className="h-4 w-4 rounded border-slate-300 accent-brand" />{person.full_name}<span className="text-xs text-muted">{person.custom_role?.name ?? person.email}</span></label>)}{profiles.filter((person) => (person.role === 'developer' || person.custom_role_id) && hasPermission(person, 'projects.view')).length === 0 && <p className="text-xs text-muted">No eligible project members found.</p>}</div></Field>
        <Field label="Status"><select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}><option value="planning">Planning</option><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option></select></Field>
        <div className="flex justify-end gap-3 pt-2"><Button type="button" variant="secondary" onClick={() => setModal(false)}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create project'}</Button></div>
      </form>
    </Modal>}
  </div>
}
