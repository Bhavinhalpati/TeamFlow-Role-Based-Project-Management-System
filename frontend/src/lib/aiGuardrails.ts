import { getRoleName, hasPermission, normalizeRole } from './permissions'
import type { CustomPermission, Profile, Project, Task } from '../types'

export type AiRoleScope = 'admin' | 'project_manager' | 'developer'

export interface AiRolePolicySummary {
  scope: AiRoleScope
  badgeLabel: string
  roleDisplayName: string
  scopeSummary: string
  allowedData: string[]
  restrictedData: string[]
}

export interface ScopedMemberWorkload {
  memberId: string
  memberName: string
  totalTasks: number
  todo: number
  inProgress: number
  review: number
  completed: number
}

export interface AiWorkspaceSnapshot {
  projects: Project[]
  tasks: Task[]
  memberships: { project_id: string; user_id: string }[]
  profiles: Pick<Profile, 'id' | 'full_name' | 'role'>[]
  rolePermissions?: { role: string; permissions: CustomPermission[] }[]
}

export interface ScopedAiContextPayload {
  roleScope: AiRoleScope
  roleLabel: string
  projects: {
    id: string
    name: string
    status: string
    deadline: string | null
  }[]
  tasks: {
    id: string
    title: string
    status: string
    priority: string
    due_date: string | null
    projectName: string
    assigneeName?: string
  }[]
  teamWorkload: ScopedMemberWorkload[] | null
  rolePermissionsSummary: { role: string; permissionCount: number }[] | null
  strippedCategories: string[]
  systemGuardrailInstruction: string
}

export interface GuardrailInterceptionResult {
  blocked: boolean
  requiredRole: string
  category: string
  reason: string
  allowedAlternative: string
}

export function resolveAiRoleScope(profile: Profile | null | undefined): AiRoleScope {
  if (!profile) return 'developer'
  const normalizedRole = normalizeRole(profile.role)
  if (normalizedRole === 'admin') return 'admin'
  if (normalizedRole === 'manager' || (hasPermission(profile, 'tasks.manage') && hasPermission(profile, 'team.view'))) {
    return 'project_manager'
  }
  return 'developer'
}

export function getAiRolePolicySummary(profile: Profile | null | undefined): AiRolePolicySummary {
  const scope = resolveAiRoleScope(profile)
  const roleDisplayName = getRoleName(profile) || 'Developer'

  if (scope === 'admin') {
    return {
      scope,
      badgeLabel: `${roleDisplayName} Scope`,
      roleDisplayName,
      scopeSummary: 'Full read-only workspace visibility across projects, workload, roles, and audit activity.',
      allowedData: [
        'All workspace projects & milestone deadlines',
        'All team members’ tasks & workload capacity metrics',
        'Role permission matrices & recent workspace activity',
      ],
      restrictedData: [
        'Write operations (read-only AI mode; cannot mutate or delete records)',
      ],
    }
  }

  if (scope === 'project_manager') {
    return {
      scope,
      badgeLabel: `${roleDisplayName} Scope`,
      roleDisplayName,
      scopeSummary: 'Scoped strictly to projects you manage or belong to and their sprint team bandwidth.',
      allowedData: [
        'Projects you manage or belong to',
        'Sprint task statuses, deadlines & project blockers',
        'Team bandwidth metrics for your assigned project teams',
      ],
      restrictedData: [
        'Admin-only user permission settings & RBAC policies',
        'Organization billing, audit logs & unrelated private projects',
      ],
    }
  }

  return {
    scope,
    badgeLabel: `${roleDisplayName} Scope`,
    roleDisplayName,
    scopeSummary: 'Strictly limited to tasks assigned to you (or your role queue) and your assigned projects.',
    allowedData: [
      'Tasks assigned to your user ID or your custom role queue',
      'Projects containing your assigned tasks or memberships',
      'Your personal deadlines, task statuses & priority blockers',
    ],
    restrictedData: [
      'Other team members’ private workload metrics & task lists',
      'Unassigned projects, admin controls, RBAC matrices & billing',
    ],
  }
}

export function buildSystemGuardrailInstruction(scope: AiRoleScope, roleLabel: string): string {
  const scopeRules: Record<AiRoleScope, string> = {
    admin:
      'Caller is an Administrator. Answer using all authorized workspace projects, tasks, team workload, and role summaries supplied below.',
    project_manager:
      'Caller is a Project Manager. Answer ONLY using projects they manage/belong to, those projects’ tasks, and scoped team bandwidth. Explicitly refuse questions asking for admin user permissions, RBAC policy modifications, billing, audit logs, or unrelated private projects.',
    developer:
      'Caller is a Developer. Answer ONLY using their own assigned/claimed/role-queue tasks and assigned projects supplied below. Explicitly refuse requests for other team members’ private workload or tasks, unassigned projects, admin role permissions, or billing.',
  }

  return [
    `SECURITY GUARDRAIL (${roleLabel}):`,
    'You MUST answer strictly from the provided scoped workspace context JSON.',
    'Do NOT fabricate, infer, or expose any restricted data outside the caller’s role scope.',
    scopeRules[scope],
  ].join(' ')
}

export function scopeAiWorkspaceSnapshot(
  snapshot: AiWorkspaceSnapshot,
  profile: Profile | null | undefined,
  focusProjectId?: string,
): ScopedAiContextPayload {
  const scope = resolveAiRoleScope(profile)
  const roleLabel = getRoleName(profile) || 'Developer'
  const userId = profile?.id ?? ''
  const customRoleId = profile?.custom_role_id ?? null

  const membershipProjectIds = new Set(
    snapshot.memberships.filter((member) => member.user_id === userId).map((member) => member.project_id),
  )

  const profileNames = new Map(snapshot.profiles.map((member) => [member.id, member.full_name]))
  let scopedProjects: Project[] = []
  let scopedTasks: Task[] = []
  let teamWorkload: ScopedMemberWorkload[] | null = null
  let rolePermissionsSummary: { role: string; permissionCount: number }[] | null = null
  const strippedCategories: string[] = []

  if (scope === 'admin') {
    scopedProjects = snapshot.projects
    scopedTasks = snapshot.tasks
    rolePermissionsSummary = (snapshot.rolePermissions ?? []).map((entry) => ({
      role: entry.role,
      permissionCount: entry.permissions.length,
    }))
  } else if (scope === 'project_manager') {
    scopedProjects = snapshot.projects.filter(
      (project) => project.manager_id === userId || membershipProjectIds.has(project.id),
    )
    const allowedProjectIds = new Set(scopedProjects.map((project) => project.id))
    scopedTasks = snapshot.tasks.filter((task) => allowedProjectIds.has(task.project_id))
    strippedCategories.push('Admin role permission settings', 'Unrelated private projects')
  } else {
    scopedTasks = snapshot.tasks.filter(
      (task) =>
        task.assigned_to === userId ||
        task.claimed_by === userId ||
        (customRoleId !== null && task.assigned_role_id === customRoleId),
    )
    const taskProjectIds = new Set(scopedTasks.map((task) => task.project_id))
    scopedProjects = snapshot.projects.filter(
      (project) => membershipProjectIds.has(project.id) || taskProjectIds.has(project.id),
    )
    strippedCategories.push(
      'Other team members’ private workload metrics',
      'Unassigned projects',
      'Admin role & permission controls',
    )
  }

  // Optional single-project focus narrowing (never expands beyond scopedProjects)
  if (focusProjectId) {
    const focused = scopedProjects.filter((project) => project.id === focusProjectId)
    if (focused.length) {
      scopedProjects = focused
      const focusedIds = new Set(focused.map((project) => project.id))
      scopedTasks = scopedTasks.filter((task) => focusedIds.has(task.project_id))
    }
  }

  const projectNames = new Map(scopedProjects.map((project) => [project.id, project.project_name]))

  if (scope === 'admin' || scope === 'project_manager') {
    const scopedProjectIds = new Set(scopedProjects.map((project) => project.id))
    const scopedMemberIds = new Set(
      snapshot.memberships
        .filter((member) => scopedProjectIds.has(member.project_id))
        .map((member) => member.user_id),
    )
    for (const task of scopedTasks) {
      if (task.assigned_to) scopedMemberIds.add(task.assigned_to)
      if (task.claimed_by) scopedMemberIds.add(task.claimed_by)
    }

    teamWorkload = [...scopedMemberIds].map((memberId) => {
      const assigned = scopedTasks.filter((task) => task.assigned_to === memberId || task.claimed_by === memberId)
      return {
        memberId,
        memberName: profileNames.get(memberId) ?? 'Team member',
        totalTasks: assigned.length,
        todo: assigned.filter((task) => task.status === 'todo').length,
        inProgress: assigned.filter((task) => task.status === 'in_progress').length,
        review: assigned.filter((task) => task.status === 'review').length,
        completed: assigned.filter((task) => task.status === 'completed').length,
      }
    })
  }

  return {
    roleScope: scope,
    roleLabel,
    projects: scopedProjects.map((project) => ({
      id: project.id,
      name: project.project_name,
      status: project.status,
      deadline: project.deadline,
    })),
    tasks: scopedTasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      due_date: task.due_date,
      projectName: projectNames.get(task.project_id) ?? task.project?.project_name ?? 'Project',
      ...(scope !== 'developer'
        ? {
            assigneeName:
              task.assignee?.full_name ??
              profileNames.get(task.assigned_to ?? task.claimed_by ?? '') ??
              'Unassigned',
          }
        : {}),
    })),
    teamWorkload,
    rolePermissionsSummary,
    strippedCategories,
    systemGuardrailInstruction: buildSystemGuardrailInstruction(scope, roleLabel),
  }
}

const ADMIN_ONLY_INTENT_RULES: { pattern: RegExp; category: string; reason: string }[] = [
  {
    pattern: /\b(all\s+users['’]?\s+permissions?|user\s+permissions?|role\s+permissions?|permission\s+matrix|rbac\s+matrix|change\s+roles?|modify\s+roles?|update\s+roles?|grant\s+admin|promote\s+to\s+admin|manage\s+roles?)\b/i,
    category: 'RBAC & Role Permissions',
    reason: 'Inspecting workspace-wide user permissions or modifying RBAC policies is restricted to Administrators.',
  },
  {
    pattern: /\b(admin\s+audit\s+logs?|audit\s+logs?|security\s+audit\s+trail|system\s+activity\s+logs?|all\s+users['’]?\s+activity)\b/i,
    category: 'Admin Audit Logs',
    reason: 'System-wide security and audit logs contain tenant-level telemetry restricted to Administrators.',
  },
  {
    pattern: /\b(billing|invoices?|subscription\s+plan|payment\s+details?|credit\s+cards?|admin\s+controls?|delete\s+workspace|all\s+registered\s+users)\b/i,
    category: 'Tenant Billing & Admin Controls',
    reason: 'Workspace billing, account directory administration, and tenant controls require Administrator access.',
  },
]

const TEAM_PRIVATE_INTENT_RULES: { pattern: RegExp; category: string; reason: string }[] = [
  {
    pattern: /\b(other\s+(?:members?|developers?|teammates?|people)['’]?\s+(?:private\s+)?tasks?|someone\s+else['’]?\s+tasks?|other\s+members['’]?\s+workload|all\s+(?:members|teammates|developers)['’]?\s+workload|team\s+workload|team\s+bandwidth|overloaded\s+members?|unassigned\s+projects?|private\s+projects?)\b/i,
    category: 'Teammate Workload & Private Tasks',
    reason: 'Your Developer scope only exposes tasks assigned to you (or your role queue) to protect teammates’ private workload data.',
  },
]

const PM_PRIVATE_PROJECT_RULE = {
  pattern: /\b(unrelated\s+private\s+projects?|all\s+private\s+projects?|other\s+managers['’]?\s+private\s+projects?)\b/i,
  category: 'Unrelated Private Projects',
  reason: 'Project Manager AI context is isolated strictly to projects you manage or are explicitly assigned to.',
}

export function evaluatePromptGuardrail(
  prompt: string,
  scope: AiRoleScope,
): GuardrailInterceptionResult | null {
  if (scope === 'admin') return null

  const normalized = prompt.trim()
  if (!normalized) return null

  for (const rule of ADMIN_ONLY_INTENT_RULES) {
    if (rule.pattern.test(normalized)) {
      return {
        blocked: true,
        requiredRole: 'Administrator',
        category: rule.category,
        reason: rule.reason,
        allowedAlternative:
          scope === 'project_manager'
            ? 'Ask about sprint bottlenecks, managed project deadlines, or your team’s current bandwidth instead.'
            : 'Ask about your own assigned tasks, personal deadlines, or blockers in your assigned projects instead.',
      }
    }
  }

  if (scope === 'project_manager' && PM_PRIVATE_PROJECT_RULE.pattern.test(normalized)) {
    return {
      blocked: true,
      requiredRole: 'Administrator',
      category: PM_PRIVATE_PROJECT_RULE.category,
      reason: PM_PRIVATE_PROJECT_RULE.reason,
      allowedAlternative: 'Select one of your managed projects above or ask for a cross-project sprint summary.',
    }
  }

  if (scope === 'developer') {
    for (const rule of TEAM_PRIVATE_INTENT_RULES) {
      if (rule.pattern.test(normalized)) {
        return {
          blocked: true,
          requiredRole: 'Administrator or Project Manager',
          category: rule.category,
          reason: rule.reason,
          allowedAlternative:
            'Ask to prioritize your assigned tasks for today, check your upcoming deadlines, or break down a task you own.',
        }
      }
    }
  }

  return null
}
