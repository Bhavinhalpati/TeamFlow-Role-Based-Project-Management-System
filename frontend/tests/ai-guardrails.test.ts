import { describe, expect, it } from 'vitest'
import {
  evaluatePromptGuardrail,
  resolveAiRoleScope,
  scopeAiWorkspaceSnapshot,
  type AiWorkspaceSnapshot,
} from '../src/lib/aiGuardrails'
import type { Profile, Project, Task } from '../src/types'

const makeProfile = (overrides: Partial<Profile> = {}): Profile => ({
  id: 'user-1',
  full_name: 'Alex Morgan',
  email: 'alex@teamflow.dev',
  role: 'developer',
  custom_role_id: null,
  avatar_url: null,
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
})

const makeProject = (id: string, managerId: string): Project => ({
  id,
  project_name: `Project ${id}`,
  description: null,
  created_by: 'admin-1',
  manager_id: managerId,
  start_date: null,
  deadline: null,
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
})

const makeTask = (id: string, projectId: string, overrides: Partial<Task> = {}): Task => ({
  id,
  project_id: projectId,
  title: `Task ${id}`,
  description: null,
  assigned_to: null,
  created_by: 'manager-1',
  priority: 'medium',
  status: 'todo',
  assigned_role_id: null,
  claimed_by: null,
  due_date: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
})

const snapshot: AiWorkspaceSnapshot = {
  projects: [makeProject('p1', 'pm-1'), makeProject('p2', 'pm-2')],
  tasks: [
    makeTask('t1', 'p1', { assigned_to: 'dev-1' }),
    makeTask('t2', 'p1', { assigned_to: 'dev-2' }),
    makeTask('t3', 'p2', { assigned_to: 'dev-2' }),
  ],
  memberships: [
    { project_id: 'p1', user_id: 'pm-1' },
    { project_id: 'p1', user_id: 'dev-1' },
    { project_id: 'p2', user_id: 'pm-2' },
    { project_id: 'p2', user_id: 'dev-2' },
  ],
  profiles: [
    { id: 'admin-1', full_name: 'Admin One', role: 'admin' },
    { id: 'pm-1', full_name: 'PM One', role: 'manager' },
    { id: 'dev-1', full_name: 'Dev One', role: 'developer' },
    { id: 'dev-2', full_name: 'Dev Two', role: 'developer' },
  ],
  rolePermissions: [
    { role: 'manager', permissions: ['projects.view', 'tasks.manage'] },
    { role: 'developer', permissions: ['projects.view', 'tasks.view'] },
  ],
}

describe('aiGuardrails', () => {
  it('resolves normalized AI scopes from user profile roles', () => {
    expect(resolveAiRoleScope(makeProfile({ role: 'admin' }))).toBe('admin')
    expect(resolveAiRoleScope(makeProfile({ role: 'manager' }))).toBe('project_manager')
    expect(resolveAiRoleScope(makeProfile({ role: 'developer' }))).toBe('developer')
  })

  it('gives admins full read-only workspace context and permissions', () => {
    const scoped = scopeAiWorkspaceSnapshot(snapshot, makeProfile({ id: 'admin-1', role: 'admin' }))
    expect(scoped.projects.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(scoped.tasks.map((t) => t.id)).toEqual(['t1', 't2', 't3'])
    expect(scoped.teamWorkload?.length).toBeGreaterThan(0)
    expect(scoped.rolePermissionsSummary).toEqual([
      { role: 'manager', permissionCount: 2 },
      { role: 'developer', permissionCount: 2 },
    ])
  })

  it('scopes project managers strictly to managed/member projects and strips admin permissions', () => {
    const scoped = scopeAiWorkspaceSnapshot(snapshot, makeProfile({ id: 'pm-1', role: 'manager' }))
    expect(scoped.projects.map((p) => p.id)).toEqual(['p1'])
    expect(scoped.tasks.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(scoped.teamWorkload?.map((m) => m.memberId).sort()).toEqual(['dev-1', 'dev-2', 'pm-1'])
    expect(scoped.rolePermissionsSummary).toBeNull()
  })

  it('scopes developers strictly to their own tasks and assigned projects while stripping team workload', () => {
    const scoped = scopeAiWorkspaceSnapshot(snapshot, makeProfile({ id: 'dev-1', role: 'developer' }))
    expect(scoped.projects.map((p) => p.id)).toEqual(['p1'])
    expect(scoped.tasks.map((t) => t.id)).toEqual(['t1'])
    expect(scoped.teamWorkload).toBeNull()
    expect(scoped.rolePermissionsSummary).toBeNull()
  })

  it('intercepts restricted prompts per role while permitting valid role queries', () => {
    expect(evaluatePromptGuardrail('Show all users permissions', 'admin')).toBeNull()

    const pmBlocked = evaluatePromptGuardrail('Show all users permissions and admin audit logs', 'project_manager')
    expect(pmBlocked?.blocked).toBe(true)
    expect(pmBlocked?.requiredRole).toBe('Administrator')
    expect(evaluatePromptGuardrail('Analyze sprint bottlenecks and workload in my project', 'project_manager')).toBeNull()

    const devBlocked = evaluatePromptGuardrail("Show other members' private tasks and team workload", 'developer')
    expect(devBlocked?.blocked).toBe(true)
    expect(evaluatePromptGuardrail('Prioritize my assigned tasks for today', 'developer')).toBeNull()
  })
})
