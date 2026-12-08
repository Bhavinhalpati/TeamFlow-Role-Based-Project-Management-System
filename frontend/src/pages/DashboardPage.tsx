import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowRight, BriefcaseBusiness, CheckCircle2, Clock3, ListTodo, Plus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, EmptyState, ErrorBanner, Loading, StatusPill } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { supabase } from '../lib/supabase'
import type { Profile, Project, Task } from '../types'

function StatCard({ title, value, note, icon: Icon, tone }: { title: string; value: number; note: string; icon: typeof Users; tone: string }) {
  return <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
    <div className="flex items-start justify-between"><div><p className="text-sm font-medium text-muted">{title}</p><p className="mt-3 text-3xl font-bold tracking-tight text-ink">{value}</p></div><div className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon size={20} /></div></div>
    <p className="mt-3 text-xs text-muted">{note}</p>
  </div>
}

export function DashboardPage() {
  const { profile } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [memberships, setMemberships] = useState<{ project_id: string; user_id: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true); setError('')
      const [projectResult, taskResult, userResult, memberResult] = await Promise.all([
        supabase.from('projects').select('*, manager:profiles!projects_manager_id_fkey(id, full_name, email)').order('created_at', { ascending: false }),
        supabase.from('tasks').select('*, project:projects(id, project_name), assignee:profiles!tasks_assigned_to_fkey(id, full_name)').order('updated_at', { ascending: false }),
        profile?.role === 'admin' ? supabase.from('profiles').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
        profile?.role === 'manager' ? supabase.from('project_members').select('project_id, user_id') : Promise.resolve({ data: [], error: null }),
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
    load().catch((loadError: Error) => { if (active) { setError(loadError.message); setLoading(false) } })
    return () => { active = false }
  }, [profile?.role])

  const myProjects = useMemo(() => profile?.role === 'manager' ? projects.filter((project) => project.manager_id === profile.id) : projects, [projects, profile])
  const currentTasks = useMemo(() => profile?.role === 'developer'
    ? tasks.filter((task) => task.assigned_to === profile.id || (profile.custom_role_id && task.assigned_role_id === profile.custom_role_id))
    : profile?.role === 'manager' ? tasks.filter((task) => myProjects.some((project) => project.id === task.project_id)) : tasks, [tasks, profile, myProjects])
  const pending = currentTasks.filter((task) => task.status === 'todo').length
  const inProgress = currentTasks.filter((task) => task.status === 'in_progress').length
  const completed = currentTasks.filter((task) => task.status === 'completed').length
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const upcomingTasks = currentTasks.filter((task) => task.due_date && task.due_date >= today && task.status !== 'completed').sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
  const upcoming = upcomingTasks.slice(0, 5)
  const assignedDevelopers = new Set(memberships.filter((member) => myProjects.some((project) => project.id === member.project_id) && member.user_id !== profile?.id).map((member) => member.user_id)).size

  if (loading) return <Loading />
  const greeting = profile?.role === 'admin' ? 'Here’s what’s happening across your workspace.' : profile?.role === 'manager' ? 'Keep your projects moving forward.' : 'Here’s what’s on your plate today.'
  return <div className="space-y-8">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-sm font-semibold capitalize text-brand">{profile?.custom_role?.name ?? profile?.role} workspace</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Good morning, {profile?.full_name?.split(' ')[0] ?? 'there'} <span aria-hidden="true">✦</span></h1><p className="mt-2 text-sm text-muted">{greeting}</p></div>
      {profile?.role === 'admin' && <Link to="/projects"><Button><Plus size={17} /> New project</Button></Link>}
    </div>
    {error && <ErrorBanner message={`Some workspace data could not be loaded: ${error}`} />}
    <div className={`grid gap-4 sm:grid-cols-2 ${profile?.role === 'developer' ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      {profile?.role === 'admin' && <>
        <StatCard title="Total users" value={users.length} note="Registered workspace members" icon={Users} tone="bg-violet-50 text-violet-600" />
        <StatCard title="Total projects" value={projects.length} note="Across all teams" icon={BriefcaseBusiness} tone="bg-indigo-50 text-indigo-600" />
        <StatCard title="Active projects" value={projects.filter((project) => project.status === 'active').length} note="Currently in progress" icon={Activity} tone="bg-emerald-50 text-emerald-600" />
        <StatCard title="Completed projects" value={projects.filter((project) => project.status === 'completed').length} note="Successfully delivered" icon={CheckCircle2} tone="bg-sky-50 text-sky-600" />
        <StatCard title="Total tasks" value={currentTasks.length} note={`${completed} completed`} icon={ListTodo} tone="bg-amber-50 text-amber-600" />
        <StatCard title="Pending tasks" value={pending} note={`${inProgress} currently in progress`} icon={Clock3} tone="bg-orange-50 text-orange-600" />
      </>}
      {profile?.role === 'manager' && <>
        <StatCard title="My projects" value={myProjects.length} note="Projects you manage" icon={BriefcaseBusiness} tone="bg-indigo-50 text-indigo-600" />
        <StatCard title="Assigned developers" value={assignedDevelopers} note="Developers on your project teams" icon={Users} tone="bg-violet-50 text-violet-600" />
        <StatCard title="Total tasks" value={currentTasks.length} note="Across your projects" icon={ListTodo} tone="bg-violet-50 text-violet-600" />
        <StatCard title="Pending" value={pending} note="Tasks not yet started" icon={Clock3} tone="bg-slate-100 text-slate-600" />
        <StatCard title="In progress" value={inProgress} note={`${pending} tasks not started`} icon={Activity} tone="bg-amber-50 text-amber-600" />
        <StatCard title="Completed" value={completed} note="Tasks finished by your team" icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" />
      </>}
      {profile?.role === 'developer' && <>
        <StatCard title={profile?.custom_role_id ? 'My role tasks' : 'Assigned to me'} value={currentTasks.length} note="Tasks across your projects" icon={ListTodo} tone="bg-indigo-50 text-indigo-600" />
        <StatCard title="To do" value={pending} note="Ready when you are" icon={Clock3} tone="bg-violet-50 text-violet-600" />
        <StatCard title="In progress" value={inProgress} note="Keep up the momentum" icon={Activity} tone="bg-amber-50 text-amber-600" />
        <StatCard title="Completed" value={completed} note="Tasks you’ve wrapped up" icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" />
        <StatCard title="Upcoming deadlines" value={upcomingTasks.length} note="Tasks due in the future" icon={Clock3} tone="bg-rose-50 text-rose-600" />
      </>}
    </div>
    <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
        <div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold text-ink">{profile?.role === 'developer' ? 'Recent task updates' : 'Project progress'}</h2><p className="mt-1 text-xs text-muted">{profile?.role === 'developer' ? 'Your latest assigned work' : 'A snapshot of your active projects'}</p></div><Link to={profile?.role === 'developer' ? '/tasks' : '/projects'} className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline">View all <ArrowRight size={14} /></Link></div>
        {profile?.role === 'developer' ? <div className="space-y-3">{currentTasks.slice(0, 5).map((task) => <Link key={task.id} to="/tasks" className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 p-3 hover:bg-slate-50"><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{task.title}</p><p className="mt-1 truncate text-xs text-muted">{task.project?.project_name ?? 'Project'}{task.due_date ? ` · Due ${new Date(`${task.due_date}T00:00:00`).toLocaleDateString()}` : ''}</p></div><StatusPill status={task.status} /></Link>)}{currentTasks.length === 0 && <EmptyState title="No tasks assigned yet" description="When a task is assigned to you, it will show up here." />}</div> :
          <div className="space-y-5">{myProjects.slice(0, 5).map((project) => {
            const projectTasks = tasks.filter((task) => task.project_id === project.id)
            const done = projectTasks.filter((task) => task.status === 'completed').length
            const percent = projectTasks.length ? Math.round(done / projectTasks.length * 100) : 0
            return <div key={project.id}><div className="mb-2 flex items-center justify-between gap-4"><div className="min-w-0"><Link to="/projects" className="truncate text-sm font-semibold text-ink hover:text-brand">{project.project_name}</Link><p className="mt-0.5 text-xs text-muted">{done} of {projectTasks.length} tasks completed</p></div><StatusPill status={project.status} /></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${percent}%` }} /></div></div>
          })}{myProjects.length === 0 && <EmptyState title="No projects yet" description="Your projects will appear here as soon as they're set up." />}</div>}
      </section>
      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
        <div className="mb-5"><h2 className="font-bold text-ink">{profile?.role === 'admin' ? 'Recent activity' : 'Upcoming deadlines'}</h2><p className="mt-1 text-xs text-muted">{profile?.role === 'admin' ? 'Latest task updates across the workspace' : 'The next due dates on your list'}</p></div>
        {profile?.role === 'admin' ? currentTasks.slice(0, 5).map((task) => <div key={task.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{task.title}</p><p className="mt-1 truncate text-xs text-muted">{task.assignee?.full_name ?? 'Unassigned'} · {task.project?.project_name ?? 'Project'}</p></div><StatusPill status={task.status} /></div>) :
          upcoming.length ? <div className="space-y-3">{upcoming.map((task) => <div key={task.id} className="flex gap-3 rounded-xl bg-slate-50 p-3.5"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand shadow-sm"><Clock3 size={18} /></div><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{task.title}</p><p className="mt-1 text-xs text-muted">{task.project?.project_name ?? 'Project'}</p><p className="mt-1 text-xs font-semibold text-rose-600">{new Date(`${task.due_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p></div></div>)}</div> : <EmptyState title="All caught up" description="There are no upcoming task deadlines right now." />}
      </section>
    </div>
  </div>
}
