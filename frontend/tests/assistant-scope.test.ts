import { describe, expect, it } from 'vitest'
import { scopeWorkspaceData, type ScopedProject, type ScopedTask } from '../../backend/supabase/functions/ai-project-assistant/scope'

const project = (id: string): ScopedProject => ({ id, project_name: `Project ${id}`, status: 'active', deadline: null, manager_id: 'manager-1' })
const task = (id: string, projectId: string, overrides: Partial<ScopedTask> = {}): ScopedTask => ({
  id,
  title: `Task ${id}`,
  description: null,
  status: 'todo',
  priority: 'medium',
  due_date: null,
  project_id: projectId,
  assigned_to: null,
  assigned_role_id: null,
  claimed_by: null,
  ...overrides,
})

describe('scopeWorkspaceData', () => {
  it('retains RLS-authorized project names for developers and includes their assigned tasks', () => {
    const result = scopeWorkspaceData(
      [project('one')],
      [task('assigned', 'one', { assigned_to: 'developer-1' }), task('other', 'one', { assigned_to: 'developer-2' })],
      'developer-1',
      null,
      false,
    )

    expect(result.projects).toEqual([project('one')])
    expect(result.tasks.map(({ id }) => id)).toEqual(['assigned'])
  })

  it('includes tasks assigned to the member’s custom role', () => {
    const result = scopeWorkspaceData(
      [project('one')],
      [task('role-task', 'one', { assigned_role_id: 'role-1' }), task('other-role', 'one', { assigned_role_id: 'role-2' })],
      'member-1',
      'role-1',
      false,
    )

    expect(result.tasks.map(({ id }) => id)).toEqual(['role-task'])
  })

  it('limits team summaries to tasks in the caller’s RLS-authorized projects', () => {
    const result = scopeWorkspaceData(
      [project('one')],
      [task('visible', 'one'), task('outside', 'two')],
      'manager-1',
      null,
      true,
    )

    expect(result.tasks.map(({ id }) => id)).toEqual(['visible'])
  })

  it('includes every authorized project for a manager even when they are not its manager', () => {
    const memberProject = { ...project('member-project'), manager_id: 'another-manager' }
    const result = scopeWorkspaceData([memberProject], [task('team-task', 'member-project')], 'manager-1', null, true)

    expect(result.projects).toEqual([memberProject])
    expect(result.tasks.map(({ id }) => id)).toEqual(['team-task'])
  })
})
