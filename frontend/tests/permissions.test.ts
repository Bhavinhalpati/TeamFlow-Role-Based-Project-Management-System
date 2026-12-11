import { describe, expect, it } from 'vitest'
import { getRoleName, hasPermission } from '../src/lib/permissions'
import type { Profile } from '../src/types'

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'member-1',
    full_name: 'Test Member',
    email: 'member@example.com',
    role: 'developer',
    custom_role_id: null,
    avatar_url: null,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('hasPermission', () => {
  it('denies permissions when there is no profile', () => {
    expect(hasPermission(null, 'projects.view')).toBe(false)
  })

  it('grants built-in developer permissions and denies management access', () => {
    const developer = profile()
    expect(hasPermission(developer, 'tasks.view')).toBe(true)
    expect(hasPermission(developer, 'tasks.update_status')).toBe(true)
    expect(hasPermission(developer, 'tasks.manage')).toBe(false)
  })

  it('uses server-loaded built-in permissions when present', () => {
    const manager = profile({ role: 'manager', role_permissions: ['projects.view'] })
    expect(hasPermission(manager, 'projects.view')).toBe(true)
    expect(hasPermission(manager, 'tasks.manage')).toBe(false)
  })

  it('uses the assigned custom role permissions instead of built-in developer defaults', () => {
    const custom = profile({
      custom_role_id: 'role-1',
      custom_role: { id: 'role-1', name: 'Reviewer', description: '', permissions: ['projects.view', 'tasks.view'] },
    })
    expect(hasPermission(custom, 'tasks.view')).toBe(true)
    expect(hasPermission(custom, 'tasks.update_status')).toBe(false)
  })

  it('denies custom role permissions until the role has been loaded', () => {
    expect(hasPermission(profile({ custom_role_id: 'role-1' }), 'projects.view')).toBe(false)
  })

  it('always grants the built-in administrator role', () => {
    expect(hasPermission(profile({ role: 'admin' }), 'tasks.delete')).toBe(true)
  })

  it('normalizes case-variant and alias role names without crashing', () => {
    expect(hasPermission(profile({ role: 'Admin' as Profile['role'] }), 'tasks.delete')).toBe(true)
    expect(hasPermission(profile({ role: 'Project Manager' as Profile['role'] }), 'tasks.manage')).toBe(true)
    expect(hasPermission(profile({ role: 'project_manager' as Profile['role'] }), 'tasks.assign')).toBe(true)
    expect(hasPermission(profile({ role: 'unknown_role' as Profile['role'] }), 'tasks.view')).toBe(true)
    expect(hasPermission(profile({ role: 'unknown_role' as Profile['role'] }), 'tasks.manage')).toBe(false)
    expect(getRoleName(profile({ role: 'Project Manager' as Profile['role'] }))).toBe('Project manager')
  })

  it('handles null custom role permissions safely', () => {
    const custom = profile({
      custom_role_id: 'role-1',
      custom_role: { id: 'role-1', name: 'Empty', description: '', permissions: null as unknown as [] },
    })
    expect(hasPermission(custom, 'tasks.view')).toBe(false)
  })
})

describe('getRoleName', () => {
  it('returns the custom role name when available', () => {
    expect(getRoleName(profile({ custom_role_id: 'role-1', custom_role: { id: 'role-1', name: 'Reviewer', description: '', permissions: [] } }))).toBe('Reviewer')
  })

  it('returns a useful fallback before a custom role has loaded', () => {
    expect(getRoleName(profile({ custom_role_id: 'role-1' }))).toBe('Custom role')
  })
})
