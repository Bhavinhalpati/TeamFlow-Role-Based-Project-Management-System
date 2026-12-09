export type Role = 'admin' | 'manager' | 'developer'
export type BuiltInRole = Exclude<Role, 'admin'>
export type ProjectStatus = 'planning' | 'active' | 'completed' | 'on_hold'
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'completed'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type CustomPermission =
  | 'projects.view'
  | 'team.view'
  | 'tasks.view'
  | 'tasks.create'
  | 'tasks.manage'
  | 'tasks.delete'
  | 'tasks.assign'
  | 'tasks.claim'
  | 'tasks.update_status'
  | 'comments.create'
  | 'comments.delete'
  | 'attachments.upload'
  | 'attachments.delete'

export interface CustomRole {
  id: string
  name: string
  description: string
  permissions: CustomPermission[]
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface BuiltInRolePermissions {
  role: BuiltInRole
  permissions: CustomPermission[]
  updated_at: string
}

export interface Profile {
  id: string
  full_name: string
  email: string
  role: Role
  custom_role_id: string | null
  custom_role?: Pick<CustomRole, 'id' | 'name' | 'description' | 'permissions'>
  role_permissions?: CustomPermission[]
  avatar_url: string | null
  created_at: string
}

export interface Project {
  id: string
  project_name: string
  description: string | null
  created_by: string
  manager_id: string
  start_date: string | null
  deadline: string | null
  status: ProjectStatus
  created_at: string
  manager?: Pick<Profile, 'id' | 'full_name' | 'email'>
}

export interface Task {
  id: string
  project_id: string
  title: string
  description: string | null
  assigned_to: string | null
  created_by: string
  priority: Priority
  status: TaskStatus
  assigned_role_id: string | null
  claimed_by: string | null
  due_date: string | null
  created_at: string
  updated_at: string
  project?: Pick<Project, 'id' | 'project_name'>
  assignee?: Pick<Profile, 'id' | 'full_name'>
  assigned_role?: Pick<CustomRole, 'id' | 'name'>
  claimant?: Pick<Profile, 'id' | 'full_name'>
}

export const roleLabels: Record<Role, string> = {
  admin: 'Administrator',
  manager: 'Project manager',
  developer: 'Developer',
}
