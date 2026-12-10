export type ScopedProject = { id: string; project_name: string; status: string; deadline: string | null; manager_id: string }
export type ScopedTask = {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  due_date: string | null
  project_id: string
  assigned_to: string | null
  assigned_role_id: string | null
  claimed_by: string | null
}

/**
 * Inputs must already be filtered by Supabase RLS. Managers receive team context
 * for projects they can access; other members receive only their own or role-queue tasks.
 */
export function scopeWorkspaceData(
  projects: ScopedProject[],
  tasks: ScopedTask[],
  userId: string,
  customRoleId: string | null,
  canReviewTeam: boolean,
) {
  const projectIds = new Set(projects.map((project) => project.id))
  const scopedTasks = tasks.filter((task) => canReviewTeam
    ? projectIds.has(task.project_id)
    : task.assigned_to === userId
      || task.claimed_by === userId
      || (customRoleId !== null && task.assigned_role_id === customRoleId))

  return { projects, tasks: scopedTasks }
}
