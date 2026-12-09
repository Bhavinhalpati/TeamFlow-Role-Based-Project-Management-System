import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { EmptyState, ErrorBanner, Loading } from '../components/ui'
import { supabase } from '../lib/supabase'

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

function WorkloadStat({ title, value }: { title: string; value: number }) {
  return <div className="min-w-0 bg-white px-4 py-4 sm:px-5">
    <p className="text-xs font-semibold text-muted">{title}</p>
    <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{value}</p>
  </div>
}

export function WorkloadPage() {
  const [rows, setRows] = useState<WorkloadRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const { data, error: loadError } = await supabase.rpc('get_team_workload')
      if (loadError) setError(loadError.message)
      setRows((data ?? []) as WorkloadRow[])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load team workload.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const totals = useMemo(() => rows.reduce((result, row) => ({
    tasks: result.tasks + row.total_tasks,
    active: result.active + row.todo_tasks + row.in_progress_tasks + row.review_tasks,
    overdue: result.overdue + row.overdue_tasks,
    completed: result.completed + row.completed_tasks,
  }), { tasks: 0, active: 0, overdue: 0, completed: 0 }), [rows])

  if (loading) return <Loading label="Loading team workload…" />

  return <div className="space-y-7">
    <div><h1 className="text-[1.65rem] leading-8 font-semibold tracking-tight text-ink">Team workload</h1><p className="mt-2 text-sm text-muted">Assigned work across projects you manage.</p></div>
    {error && <ErrorBanner message={error} />}
    <div className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 xl:grid-cols-4">
      <WorkloadStat title="Team members" value={rows.length} />
      <WorkloadStat title="Assigned tasks" value={totals.tasks} />
      <WorkloadStat title="Active tasks" value={totals.active} />
      <WorkloadStat title="Overdue tasks" value={totals.overdue} />
    </div>
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-4"><div><h2 className="font-bold text-ink">Individual workload</h2><p className="mt-1 text-xs text-muted">Progress and overdue work by project teammate</p></div><div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700"><CheckCircle2 size={15} />{totals.completed} completed</div></div>
      {rows.length ? <div className="space-y-5">{rows.map((row) => {
        const active = row.todo_tasks + row.in_progress_tasks + row.review_tasks
        const denominator = Math.max(row.total_tasks, 1)
        const completedPercent = Math.round(row.completed_tasks / denominator * 100)
        const todoPercent = Math.round(row.todo_tasks / denominator * 100)
        const progressPercent = Math.round(row.in_progress_tasks / denominator * 100)
        const reviewPercent = Math.round(row.review_tasks / denominator * 100)
        return <article key={row.user_id} className="rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">{row.full_name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{row.full_name}</p><p className="mt-0.5 truncate text-xs text-muted">{row.role_name} · {row.project_count} {row.project_count === 1 ? 'project' : 'projects'}</p></div></div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><span><strong className="text-ink">{row.total_tasks}</strong> assigned</span><span><strong className="text-ink">{active}</strong> active</span><span className={row.overdue_tasks ? 'font-semibold text-rose-600' : ''}><strong>{row.overdue_tasks}</strong> overdue</span></div>
          </div>
          <div className="mt-4"><div className="mb-1.5 flex justify-between text-[11px] text-muted"><span>Task distribution</span><span>{row.completed_tasks} completed · {completedPercent}%</span></div><div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100" aria-label={`${row.full_name}: ${todoPercent}% to do, ${progressPercent}% in progress, ${reviewPercent}% in review, ${completedPercent}% completed`}><span className="bg-slate-400" style={{ width: `${todoPercent}%` }} /><span className="bg-blue-500" style={{ width: `${progressPercent}%` }} /><span className="bg-amber-500" style={{ width: `${reviewPercent}%` }} /><span className="bg-emerald-500" style={{ width: `${completedPercent}%` }} /></div></div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted"><span>{row.todo_tasks} to do</span><span>{row.in_progress_tasks} in progress</span><span>{row.review_tasks} in review</span><span>{row.completed_tasks} completed</span></div>
        </article>
      })}</div> : <EmptyState title="No team workload yet" description="Members and task statistics will appear here for projects you manage." />}
    </section>
  </div>
}
