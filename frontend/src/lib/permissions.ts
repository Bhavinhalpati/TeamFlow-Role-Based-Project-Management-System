import type { CustomPermission, Profile } from '../types'

export const customPermissionGroups: { label: string; permissions: { id: CustomPermission; label: string }[] }[] = [
  {
    label: 'Workspace access',
    permissions: [
      { id: 'projects.view', label: 'View projects the member belongs to' },
      { id: 'team.view', label: 'View project teammates' },
    ],
  },
  {
    label: 'Tasks',
    permissions: [
      { id: 'tasks.view', label: 'View tasks assigned to this role or member' },
      { id: 'tasks.create', label: 'Create tasks in managed projects' },
      { id: 'tasks.manage', label: 'Edit and manage tasks in managed projects' },
      { id: 'tasks.delete', label: 'Delete tasks in managed projects' },
      { id: 'tasks.assign', label: 'Assign tasks to members or roles' },
      { id: 'tasks.claim', label: 'Claim tasks assigned to this role' },
      { id: 'tasks.update_status', label: 'Update status on assigned or claimed tasks' },
    ],
  },
  {
    label: 'Collaboration',
    permissions: [
      { id: 'comments.create', label: 'Add task comments' },
      { id: 'comments.delete', label: 'Delete comments in accessible projects' },
      { id: 'attachments.upload', label: 'Upload task attachments' },
      { id: 'attachments.delete', label: 'Delete attachments in accessible projects' },
    ],
  },
]

const builtInPermissions: Record<Profile['role'], CustomPermission[]> = {
  admin: customPermissionGroups.flatMap((group) => group.permissions.map((permission) => permission.id)),
  manager: [
    'projects.view',
    'team.view',
    'tasks.view',
    'tasks.create',
    'tasks.manage',
    'tasks.delete',
    'tasks.assign',
    'tasks.update_status',
    'comments.create',
    'comments.delete',
    'attachments.upload',
    'attachments.delete',
  ],
  developer: [
    'projects.view',
    'team.view',
    'tasks.view',
    'tasks.claim',
    'tasks.update_status',
    'comments.create',
    'attachments.upload',
  ],
}

export function normalizeRole(role: string | null | undefined): Profile['role'] {
  const value = (role ?? '').trim().toLowerCase()
  if (value === 'admin' || value === 'administrator') return 'admin'
  if (value === 'manager' || value === 'project_manager' || value === 'project manager') return 'manager'
  return 'developer'
}

export function hasPermission(profile: Profile | null | undefined, permission: CustomPermission) {
  if (!profile) return false
  const normalizedRole = normalizeRole(profile.role)
  if (normalizedRole === 'admin') return true
  if (profile.custom_role_id) return profile.custom_role?.permissions?.includes(permission) ?? false
  const permissions = profile.role_permissions ?? builtInPermissions[normalizedRole]
  return permissions?.includes(permission) ?? false
}

export function getRoleName(profile: Profile | null | undefined) {
  if (!profile) return ''
  if (profile.custom_role_id) return profile.custom_role?.name ?? 'Custom role'
  return {
    admin: 'Administrator',
    manager: 'Project manager',
    developer: 'Developer',
  }[normalizeRole(profile.role)]
}
