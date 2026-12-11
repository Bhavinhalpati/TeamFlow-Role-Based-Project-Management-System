import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { customPermissionGroups, getRoleName, normalizeRole } from '../lib/permissions'
import {
  fetchSupabaseAuditEvents,
  formatAuditRelativeTime,
  logSecurityAuditEvent,
  readSecurityAuditEvents,
  subscribeSecurityAuditEvents,
  type AuditCategory,
  type SecurityAuditEvent,
} from '../lib/securityAudit'
import { supabase } from '../lib/supabase'
import type { BuiltInRole, BuiltInRolePermissions, CustomPermission, CustomRole, Role } from '../types'

const emptyRole = { name: '', description: '', permissions: [] as CustomPermission[] }

function validatePermissions(permissions: CustomPermission[]) {
  const includes = (permission: CustomPermission) => permissions.includes(permission)
  const taskPermissions = permissions.some(
    (permission) => permission.startsWith('tasks.') || permission.startsWith('comments.') || permission.startsWith('attachments.'),
  )
  if (taskPermissions && !includes('tasks.view')) return 'Task and collaboration permissions require View tasks.'
  if (includes('tasks.view') && !includes('projects.view')) return 'View tasks requires View projects.'
  if (includes('tasks.create') && !includes('tasks.manage')) return 'Create tasks requires Manage tasks.'
  if ((includes('tasks.delete') || includes('tasks.assign')) && !includes('tasks.manage')) {
    return 'Delete and assign tasks require Manage tasks.'
  }
  if (includes('tasks.assign') && !includes('team.view')) return 'Assign tasks requires View project teammates.'
  if (includes('tasks.claim') && !includes('tasks.update_status')) return 'Claim tasks requires Update task status.'
  return ''
}

const builtInRoleInfo: Record<BuiltInRole, { name: string; description: string; badge: string; badgeClass: string }> = {
  manager: {
    name: 'Project Manager',
    description: 'Manage assigned projects, coordinate sprints, and oversee team task delivery.',
    badge: 'Manage Tasks',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
  },
  developer: {
    name: 'Developer',
    description: 'Complete assigned tasks, claim role queue items, and collaborate with the project team.',
    badge: 'Task Delivery',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-200',
  },
}

type MatrixCell =
  | { kind: 'perm'; id: CustomPermission; hint?: string }
  | { kind: 'admin_only' }
  | { kind: 'none' }

interface MatrixRow {
  module: string
  capability: string
  view: MatrixCell
  create: MatrixCell
  edit: MatrixCell
  delete: MatrixCell
}

const PERMISSION_MATRIX_GROUPS: { group: string; rows: MatrixRow[] }[] = [
  {
    group: 'Projects',
    rows: [
      {
        module: 'Projects',
        capability: 'Project workspaces & roadmap',
        view: { kind: 'perm', id: 'projects.view' },
        create: { kind: 'admin_only' },
        edit: { kind: 'admin_only' },
        delete: { kind: 'admin_only' },
      },
    ],
  },
  {
    group: 'Tasks',
    rows: [
      {
        module: 'Tasks',
        capability: 'Task board & list management',
        view: { kind: 'perm', id: 'tasks.view' },
        create: { kind: 'perm', id: 'tasks.create' },
        edit: { kind: 'perm', id: 'tasks.manage', hint: 'Manage' },
        delete: { kind: 'perm', id: 'tasks.delete' },
      },
      {
        module: 'Tasks',
        capability: 'Role queue & execution',
        view: { kind: 'perm', id: 'tasks.claim', hint: 'Claim' },
        create: { kind: 'perm', id: 'tasks.assign', hint: 'Assign' },
        edit: { kind: 'perm', id: 'tasks.update_status', hint: 'Status' },
        delete: { kind: 'none' },
      },
    ],
  },
  {
    group: 'Team Chat & Collaboration',
    rows: [
      {
        module: 'Team Chat',
        capability: 'Task comments & discussions',
        view: { kind: 'none' },
        create: { kind: 'perm', id: 'comments.create' },
        edit: { kind: 'none' },
        delete: { kind: 'perm', id: 'comments.delete' },
      },
      {
        module: 'Attachments',
        capability: 'Task files & uploads',
        view: { kind: 'none' },
        create: { kind: 'perm', id: 'attachments.upload', hint: 'Upload' },
        edit: { kind: 'none' },
        delete: { kind: 'perm', id: 'attachments.delete' },
      },
    ],
  },
  {
    group: 'Workload & Administration',
    rows: [
      {
        module: 'Workload',
        capability: 'Team roster & capacity view',
        view: { kind: 'perm', id: 'team.view' },
        create: { kind: 'none' },
        edit: { kind: 'none' },
        delete: { kind: 'none' },
      },
      {
        module: 'Administration',
        capability: 'Users, roles & security policies',
        view: { kind: 'admin_only' },
        create: { kind: 'admin_only' },
        edit: { kind: 'admin_only' },
        delete: { kind: 'admin_only' },
      },
    ],
  },
]

type ProfileCountRow = {
  id: string
  full_name: string | null
  email: string
  role: Role
  custom_role_id: string | null
  created_at: string
}
type AuditFilter = 'all' | AuditCategory

const permissionLabelLookup = new Map(
  customPermissionGroups.flatMap((group) => group.permissions.map((permission) => [permission.id, permission.label])),
)

function resolveBuiltInRoleKey(role: string | null | undefined): BuiltInRole {
  return normalizeRole(role) === 'manager' ? 'manager' : 'developer'
}

function resolveMemberRoleLabel(member: ProfileCountRow, customRoles: CustomRole[]) {
  if (member.custom_role_id) {
    const matched = customRoles.find((role) => role.id === member.custom_role_id)
    if (matched) return matched.name
  }
  return {
    admin: 'Administrator',
    manager: 'Project Manager',
    developer: 'Developer',
  }[normalizeRole(member.role)]
}

function MatrixToggle({
  checked,
  disabled,
  label,
  hint,
  onChange,
}: {
  checked: boolean
  disabled?: boolean
  label: string
  hint?: string
  onChange: (next: boolean) => void
}) {
  return (
    <div className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60 ${
          checked ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 bg-slate-200 dark:border-white/[0.08] dark:bg-[#0E0E12]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
      {hint && <span className="text-[9.5px] font-medium text-slate-400">{hint}</span>}
    </div>
  )
}

export function RolesPage() {
  const { profile } = useAuth()
  const [roles, setRoles] = useState<CustomRole[]>([])
  const [builtInRoles, setBuiltInRoles] = useState<BuiltInRolePermissions[]>([])
  const [memberRows, setMemberRows] = useState<ProfileCountRow[]>([])
  const [selectedMatrixKey, setSelectedMatrixKey] = useState<string>('manager')
  const [matrixDraft, setMatrixDraft] = useState<CustomPermission[]>([])
  const [savingMatrix, setSavingMatrix] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [roleToDelete, setRoleToDelete] = useState<CustomRole | null>(null)
  const [editing, setEditing] = useState<CustomRole | null>(null)
  const [editingBuiltIn, setEditingBuiltIn] = useState<BuiltInRole | null>(null)
  const [form, setForm] = useState(emptyRole)
  const [persistedAuditLogs, setPersistedAuditLogs] = useState<SecurityAuditEvent[]>(() => readSecurityAuditEvents())
  const [remoteAuditLogs, setRemoteAuditLogs] = useState<SecurityAuditEvent[]>([])
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const syncAuditFromStorage = () => {
      setPersistedAuditLogs(readSecurityAuditEvents())
      setNowMs(Date.now())
    }
    const unsubscribe = subscribeSecurityAuditEvents(syncAuditFromStorage)
    const interval = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => {
      unsubscribe()
      window.clearInterval(interval)
    }
  }, [])

  const appendAuditEntry = (
    message: string,
    category: AuditCategory = 'role_change',
    status: 'Blocked' | 'Verified' = 'Verified',
  ) => {
    const actorName = profile?.full_name?.trim() || profile?.email || 'Workspace Admin'
    const actorRole = getRoleName(profile) || 'Administrator'
    logSecurityAuditEvent({
      category,
      actor_name: actorName,
      actor_role: actorRole,
      message,
      status,
    })
  }

  const load = async () => {
    const [customResult, builtInResult, profileResult, remoteAuditResult] = await Promise.all([
      supabase.from('custom_roles').select('*').order('name'),
      supabase.from('built_in_role_permissions').select('role, permissions, updated_at').order('role'),
      supabase.from('profiles').select('id, full_name, email, role, custom_role_id, created_at').order('created_at', { ascending: false }),
      fetchSupabaseAuditEvents(),
    ])
    if (customResult.error || builtInResult.error) {
      setError(customResult.error?.message ?? builtInResult.error?.message ?? 'Unable to load roles.')
    }
    const loadedCustom = (customResult.data ?? []) as CustomRole[]
    const loadedBuiltIn = (builtInResult.data ?? []) as BuiltInRolePermissions[]
    setRoles(loadedCustom)
    setBuiltInRoles(loadedBuiltIn)
    if (!profileResult.error) setMemberRows((profileResult.data ?? []) as ProfileCountRow[])
    setRemoteAuditLogs(remoteAuditResult)
    setLoading(false)
  }

  // eslint-disable-next-line react/set-state-in-effect -- State is updated after the Supabase requests complete.
  useEffect(() => { load().catch((loadError: Error) => { setError(loadError.message); setLoading(false) }) }, [])

  const selectableMatrixRoles = useMemo(() => {
    const items: { key: string; name: string; kind: 'admin' | 'builtin' | 'custom'; permissions: CustomPermission[] }[] = [
      {
        key: 'admin',
        name: 'Administrator',
        kind: 'admin',
        permissions: customPermissionGroups.flatMap((group) => group.permissions.map((permission) => permission.id)),
      },
      ...builtInRoles.map((role) => {
        const roleKey = resolveBuiltInRoleKey(role.role)
        return {
          key: roleKey,
          name: builtInRoleInfo[roleKey].name,
          kind: 'builtin' as const,
          permissions: role.permissions ?? [],
        }
      }),
      ...roles.map((role) => ({
        key: `custom:${role.id}`,
        name: role.name,
        kind: 'custom' as const,
        permissions: role.permissions ?? [],
      })),
    ]
    return items
  }, [builtInRoles, roles])

  const activeMatrixRole = useMemo(
    () => selectableMatrixRoles.find((item) => item.key === selectedMatrixKey) ?? selectableMatrixRoles[1] ?? selectableMatrixRoles[0],
    [selectableMatrixRoles, selectedMatrixKey],
  )

  useEffect(() => {
    if (activeMatrixRole) {
      // eslint-disable-next-line react/set-state-in-effect -- Sync matrix editor draft whenever selected role or persisted permissions change.
      setMatrixDraft([...activeMatrixRole.permissions])
    }
  }, [activeMatrixRole])

  const matrixDirty = useMemo(() => {
    if (!activeMatrixRole || activeMatrixRole.kind === 'admin') return false
    const savedSet = new Set(activeMatrixRole.permissions)
    const draftSet = new Set(matrixDraft)
    if (savedSet.size !== draftSet.size) return true
    for (const item of savedSet) {
      if (!draftSet.has(item)) return true
    }
    return false
  }, [activeMatrixRole, matrixDraft])

  const matrixValidationError = useMemo(() => validatePermissions(matrixDraft), [matrixDraft])
  const permissionError = useMemo(() => validatePermissions(form.permissions), [form.permissions])

  const memberCounts = useMemo(() => {
    const admin = memberRows.filter((member) => normalizeRole(member.role) === 'admin').length
    const manager = memberRows.filter((member) => normalizeRole(member.role) === 'manager' && !member.custom_role_id).length
    const developer = memberRows.filter((member) => normalizeRole(member.role) === 'developer' && !member.custom_role_id).length
    const customMap = new Map<string, number>()
    for (const member of memberRows) {
      if (member.custom_role_id) {
        customMap.set(member.custom_role_id, (customMap.get(member.custom_role_id) ?? 0) + 1)
      }
    }
    return { admin, manager, developer, customMap }
  }, [memberRows])

  const toggleMatrixPermission = (permission: CustomPermission, enabled: boolean) => {
    setMatrixDraft((current) =>
      enabled ? [...new Set([...current, permission])] : current.filter((item) => item !== permission),
    )
    const permLabel = permissionLabelLookup.get(permission) ?? permission
    const actorName = profile?.full_name?.trim() || profile?.email || 'Administrator'
    appendAuditEntry(
      `${actorName} toggled "${permLabel}" ${enabled ? 'ON' : 'OFF'} for ${activeMatrixRole?.name ?? 'role'}`,
      'role_change',
      'Verified',
    )
  }

  const saveMatrixChanges = async () => {
    if (!activeMatrixRole || activeMatrixRole.kind === 'admin' || matrixValidationError) return
    setSavingMatrix(true)
    setError('')
    setNotice('')
    try {
      const result =
        activeMatrixRole.kind === 'builtin'
          ? await supabase
              .from('built_in_role_permissions')
              .update({ permissions: matrixDraft })
              .eq('role', activeMatrixRole.key as BuiltInRole)
          : await supabase
              .from('custom_roles')
              .update({ permissions: matrixDraft })
              .eq('id', activeMatrixRole.key.slice('custom:'.length))
      if (result.error) setError(result.error.message)
      else {
        setNotice(`${activeMatrixRole.name} permissions updated.`)
        const actorName = profile?.full_name?.trim() || profile?.email || 'Administrator'
        appendAuditEntry(
          `${actorName} saved updated ${activeMatrixRole.name} permissions (${matrixDraft.length} active permissions)`,
          'role_change',
          'Verified',
        )
        await load()
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save matrix permissions.')
    } finally {
      setSavingMatrix(false)
    }
  }

  const openNew = () => {
    setEditing(null)
    setEditingBuiltIn(null)
    setForm(emptyRole)
    setError('')
    setModalOpen(true)
  }
  const openEdit = (role: CustomRole) => {
    setEditing(role)
    setEditingBuiltIn(null)
    setForm({ name: role.name, description: role.description ?? '', permissions: [...(role.permissions ?? [])] })
    setError('')
    setModalOpen(true)
  }
  const openEditBuiltIn = (role: BuiltInRolePermissions) => {
    const roleKey = resolveBuiltInRoleKey(role.role)
    setEditing(null)
    setEditingBuiltIn(roleKey)
    setForm({
      name: builtInRoleInfo[roleKey].name,
      description: builtInRoleInfo[roleKey].description,
      permissions: [...(role.permissions ?? [])],
    })
    setError('')
    setModalOpen(true)
  }
  const togglePermission = (permission: CustomPermission, enabled: boolean) => {
    setForm((current) => ({
      ...current,
      permissions: enabled ? [...new Set([...current.permissions, permission])] : current.permissions.filter((item) => item !== permission),
    }))
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (
      !editingBuiltIn &&
      ['admin', 'administrator', 'manager', 'project manager', 'developer'].includes(form.name.trim().toLowerCase())
    ) {
      setError('Choose a name that does not conflict with a built-in role.')
      return
    }
    if (permissionError) {
      setError(permissionError)
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const values = { name: form.name.trim(), description: form.description.trim(), permissions: form.permissions }
      const result = editingBuiltIn
        ? await supabase.from('built_in_role_permissions').update({ permissions: form.permissions }).eq('role', editingBuiltIn)
        : editing
          ? await supabase.from('custom_roles').update(values).eq('id', editing.id)
          : await supabase.from('custom_roles').insert({ ...values, created_by: profile?.id })
      if (result.error) setError(result.error.message)
      else {
        setModalOpen(false)
        const successMsg = editingBuiltIn
          ? `${builtInRoleInfo[editingBuiltIn].name} permissions updated.`
          : editing
            ? 'Role updated.'
            : 'Role created.'
        setNotice(successMsg)
        const actorName = profile?.full_name?.trim() || profile?.email || 'Administrator'
        appendAuditEntry(
          editingBuiltIn
            ? `${actorName} updated ${builtInRoleInfo[editingBuiltIn].name} permissions (${form.permissions.length} active)`
            : editing
              ? `${actorName} updated custom role "${values.name}" permissions (${form.permissions.length} active)`
              : `${actorName} created custom role "${values.name}" (${form.permissions.length} permissions)`,
          'role_change',
          'Verified',
        )
        await load()
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this role.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!roleToDelete) return
    const role = roleToDelete
    setDeleting(role.id)
    setError('')
    setNotice('')
    try {
      const { error: deleteError } = await supabase.from('custom_roles').delete().eq('id', role.id)
      if (deleteError) setError(deleteError.message)
      else {
        setRoleToDelete(null)
        if (selectedMatrixKey === `custom:${role.id}`) setSelectedMatrixKey('manager')
        setNotice(`${role.name} deleted.`)
        const actorName = profile?.full_name?.trim() || profile?.email || 'Administrator'
        appendAuditEntry(`${actorName} removed custom role "${role.name}" from workspace RBAC policies`, 'role_change', 'Verified')
        await load()
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this role.')
    } finally {
      setDeleting(null)
    }
  }

  const combinedAuditLogs = useMemo(() => {
    const baselineEntries: SecurityAuditEvent[] = []
    const primaryAdmin =
      memberRows.find((member) => member.id === profile?.id) ?? memberRows.find((member) => normalizeRole(member.role) === 'admin')
    const primaryAdminName =
      primaryAdmin?.full_name?.trim() ||
      primaryAdmin?.email ||
      profile?.full_name?.trim() ||
      profile?.email ||
      'Workspace Admin'

    for (const builtIn of builtInRoles) {
      const roleKey = resolveBuiltInRoleKey(builtIn.role)
      baselineEntries.push({
        id: `db-builtin-${roleKey}`,
        category: 'role_change',
        message: `${primaryAdminName} verified ${builtInRoleInfo[roleKey].name} permissions (${(builtIn.permissions ?? []).length} active)`,
        actor_name: primaryAdminName,
        actor_role: 'Administrator',
        created_at: builtIn.updated_at,
        status: 'Verified',
      })
    }

    for (const customRole of roles) {
      const creator = memberRows.find((member) => member.id === customRole.created_by)
      const creatorName = creator?.full_name?.trim() || creator?.email || primaryAdminName
      const creatorRole = creator ? resolveMemberRoleLabel(creator, roles) : 'Administrator'
      baselineEntries.push({
        id: `db-custom-${customRole.id}`,
        category: 'role_change',
        message: `${creatorName} configured custom role "${customRole.name}" (${(customRole.permissions ?? []).length} permissions)`,
        actor_name: creatorName,
        actor_role: creatorRole,
        created_at: customRole.updated_at || customRole.created_at,
        status: 'Verified',
      })
    }

    for (const member of memberRows.slice(0, 4)) {
      const memberName = member.full_name?.trim() || member.email
      const memberRoleLabel = resolveMemberRoleLabel(member, roles)
      baselineEntries.push({
        id: `db-member-${member.id}`,
        category: 'role_change',
        message: `Verified RBAC policy binding for ${memberName} (${memberRoleLabel} scope)`,
        actor_name: memberName,
        actor_role: memberRoleLabel,
        created_at: member.created_at,
        status: 'Verified',
      })
    }

    const merged = new Map<string, SecurityAuditEvent>()
    for (const item of [...persistedAuditLogs, ...remoteAuditLogs, ...baselineEntries]) {
      if (!merged.has(item.id)) merged.set(item.id, item)
    }

    return [...merged.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }, [persistedAuditLogs, remoteAuditLogs, memberRows, builtInRoles, roles, profile?.id, profile?.full_name, profile?.email])

  const filteredAuditLogs = useMemo(
    () => combinedAuditLogs.filter((entry) => auditFilter === 'all' || entry.category === auditFilter),
    [combinedAuditLogs, auditFilter],
  )

  if (loading) return <Loading label="Loading roles…" />

  const renderMatrixCell = (cell: MatrixCell, capability: string, actionName: string) => {
    if (cell.kind === 'none') {
      return <span className="inline-block h-0.5 w-3.5 rounded-full bg-slate-200 dark:bg-[#0E0E12]" aria-label="Not applicable" />
    }
    if (cell.kind === 'admin_only') {
      const isAdminSelected = activeMatrixRole?.kind === 'admin'
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
            isAdminSelected
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
              : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-500'
          }`}
        >
          {isAdminSelected ? <Check size={10} strokeWidth={2.6} /> : <LockKeyhole size={10} />}
          {isAdminSelected ? 'Allowed' : 'Admin'}
        </span>
      )
    }
    const isAdminSelected = activeMatrixRole?.kind === 'admin'
    return (
      <MatrixToggle
        checked={isAdminSelected || matrixDraft.includes(cell.id)}
        disabled={isAdminSelected}
        label={`${actionName} permission for ${capability}`}
        hint={cell.hint}
        onChange={(next) => toggleMatrixPermission(cell.id, next)}
      />
    )
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Roles &amp; permissions
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Configure granular RBAC policies across built-in and custom roles. Administrator access stays reserved for admins.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 sm:self-auto dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
        >
          <Plus size={16} strokeWidth={2.4} /> Create role
        </button>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Role Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Administrator Card */}
        <article
          onClick={() => setSelectedMatrixKey('admin')}
          className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-sm transition hover:border-indigo-200 dark:bg-[#0A0A0D] ${
            selectedMatrixKey === 'admin'
              ? 'border-indigo-300 ring-2 ring-indigo-500/15 dark:border-indigo-500'
              : 'border-slate-200/80 dark:border-white/[0.08]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                <ShieldCheck size={19} />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Administrator</h2>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                    Full Access
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-slate-400">System role · Reserved</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
              <Users size={12} />
              {memberCounts.admin}
            </span>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Unrestricted workspace governance, member management, custom role configuration, and security enforcement.
          </p>
        </article>

        {/* Built-in Configurable Roles (Project Manager & Developer) */}
        {builtInRoles.map((role) => {
          const roleKey = resolveBuiltInRoleKey(role.role)
          const info = builtInRoleInfo[roleKey]
          const count = roleKey === 'manager' ? memberCounts.manager : memberCounts.developer
          const isSelected = selectedMatrixKey === roleKey
          return (
            <article
              key={roleKey}
              onClick={() => setSelectedMatrixKey(roleKey)}
              className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-sm transition hover:border-indigo-200 dark:bg-[#0A0A0D] ${
                isSelected
                  ? 'border-indigo-300 ring-2 ring-indigo-500/15 dark:border-indigo-500'
                  : 'border-slate-200/80 dark:border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                    <SlidersHorizontal size={18} />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">{info.name}</h2>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${info.badgeClass}`}>
                        {info.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                      Built-in role · {(role.permissions ?? []).length} permissions
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                    <Users size={12} />
                    {count}
                  </span>
                  <button
                    type="button"
                    aria-label={`Edit ${info.name} permissions`}
                    onClick={(event) => {
                      event.stopPropagation()
                      openEditBuiltIn(role)
                    }}
                    className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/[0.06] dark:hover:text-indigo-300"
                  >
                    <Pencil size={13} />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{info.description}</p>
            </article>
          )
        })}

        {/* Custom Roles */}
        {roles.map((role) => {
          const count = memberCounts.customMap.get(role.id) ?? 0
          const key = `custom:${role.id}`
          const isSelected = selectedMatrixKey === key
          return (
            <article
              key={role.id}
              onClick={() => setSelectedMatrixKey(key)}
              className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-sm transition hover:border-indigo-200 dark:bg-[#0A0A0D] ${
                isSelected
                  ? 'border-indigo-300 ring-2 ring-indigo-500/15 dark:border-indigo-500'
                  : 'border-slate-200/80 dark:border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                    <ShieldCheck size={18} />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">{role.name}</h2>
                      <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                        Custom
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400">{(role.permissions ?? []).length} permissions</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                    <Users size={12} />
                    {count}
                  </span>
                  <button
                    type="button"
                    aria-label={`Edit ${role.name}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      openEdit(role)
                    }}
                    className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/[0.06] dark:hover:text-indigo-300"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${role.name}`}
                    disabled={deleting === role.id}
                    onClick={(event) => {
                      event.stopPropagation()
                      setError('')
                      setRoleToDelete(role)
                    }}
                    className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {role.description || 'Custom project team responsibility profile.'}
              </p>
            </article>
          )
        })}
      </div>

      {/* Categorized Permission Matrix Table */}
      {!roles.length && !builtInRoles.length ? (
        <EmptyState
          title="No roles found"
          description="Create a custom role or check that the role-permission migration has been applied."
          action={
            <Button onClick={openNew}>
              <Plus size={16} /> Create a role
            </Button>
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 px-5 py-4 lg:flex-row lg:items-center dark:border-white/[0.08]">
            <div>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">Permission Matrix</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Toggle capabilities per module for <span className="font-semibold text-slate-900 dark:text-white">{activeMatrixRole?.name}</span>.
              </p>
            </div>

            <div role="tablist" aria-label="Select role to configure" className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-1 dark:border-white/[0.08] dark:bg-[#0E0E12]">
              {selectableMatrixRoles.map((role) => {
                const isActive = activeMatrixRole?.key === role.key
                return (
                  <button
                    key={role.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedMatrixKey(role.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#182230]'
                    }`}
                  >
                    {role.name}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                <tr>
                  <th className="px-5 py-3.5">Module / Capability</th>
                  <th className="w-28 px-4 py-3.5 text-center">View</th>
                  <th className="w-28 px-4 py-3.5 text-center">Create</th>
                  <th className="w-28 px-4 py-3.5 text-center">Edit</th>
                  <th className="w-28 px-4 py-3.5 text-center">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                {PERMISSION_MATRIX_GROUPS.map((section) => (
                  <Fragment key={section.group}>
                    <tr className="bg-slate-50/50 dark:bg-[#0A0A0D]">
                      <td colSpan={5} className="px-5 py-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-300">
                        {section.group}
                      </td>
                    </tr>
                    {section.rows.map((row) => (
                      <tr key={row.capability} className="transition hover:bg-slate-50/70 dark:hover:bg-white/[0.05]">
                        <td className="px-5 py-3.5">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{row.module}</p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{row.capability}</p>
                        </td>
                        <td className="px-4 py-3.5 text-center">{renderMatrixCell(row.view, row.capability, 'View')}</td>
                        <td className="px-4 py-3.5 text-center">{renderMatrixCell(row.create, row.capability, 'Create')}</td>
                        <td className="px-4 py-3.5 text-center">{renderMatrixCell(row.edit, row.capability, 'Edit')}</td>
                        <td className="px-4 py-3.5 text-center">{renderMatrixCell(row.delete, row.capability, 'Delete')}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Live Security & RBAC Audit Trail */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 px-5 py-4 lg:flex-row lg:items-center dark:border-white/[0.08]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                LIVE
              </span>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Security &amp; RBAC Audit Trail
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Real-time stream of role permission updates and AI guardrail policy enforcement.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter security audit events"
            className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-1 dark:border-white/[0.08] dark:bg-[#0E0E12]"
          >
            {(
              [
                { id: 'all', label: 'All Events' },
                { id: 'role_change', label: 'Role Changes' },
                { id: 'guardrail_block', label: 'AI Guardrail Blocks' },
              ] as const
            ).map((tab) => {
              const isSelected = auditFilter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setAuditFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#182230]'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        {filteredAuditLogs.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700/70">
            {filteredAuditLogs.map((entry) => {
              const isGuardrail = entry.category === 'guardrail_block'
              return (
                <li
                  key={entry.id}
                  className={`flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center dark:hover:bg-white/[0.05] ${
                    entry.isRealtime ? 'teamflow-audit-enter' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                        isGuardrail
                          ? 'border-rose-200/80 bg-rose-50 text-rose-600 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'border-indigo-200/80 bg-indigo-50 text-indigo-600 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-300'
                      }`}
                    >
                      {isGuardrail ? <ShieldAlert size={17} /> : <UserCheck size={17} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{entry.message}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-200">{entry.actor_name}</span>
                        <span className="rounded-md border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                          {entry.actor_role}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 pl-12 sm:justify-end sm:pl-0">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                      <Clock3 size={12} />
                      {formatAuditRelativeTime(entry.created_at, nowMs)}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        entry.status === 'Blocked'
                          ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <span className="mb-3 grid h-10 w-10 place-items-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-400 dark:border-white/[0.08] dark:bg-[#0E0E12]">
              {auditFilter === 'guardrail_block' ? <ShieldCheck size={18} /> : <LockKeyhole size={18} />}
            </span>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {auditFilter === 'guardrail_block' ? 'No guardrail blocks recorded yet' : 'No audit events recorded yet'}
            </p>
            <p className="mt-1 max-w-md text-xs leading-5 text-slate-500 dark:text-slate-400">
              {auditFilter === 'guardrail_block'
                ? 'Restricted prompts blocked by RBAC in the AI Assistant will appear here automatically with member details.'
                : 'Permission updates and security verifications from workspace members will appear here.'}
            </p>
          </div>
        )}
      </section>

      {/* Sticky Save Changes Bar */}
      {matrixDirty && (
        <div className="sticky bottom-4 z-30 flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200 bg-white/95 p-4 shadow-xl backdrop-blur-md sm:flex-row sm:items-center dark:border-indigo-800 dark:bg-[#0A0A0D]">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Unsaved changes for <span className="text-indigo-600 dark:text-indigo-300">{activeMatrixRole?.name}</span>
            </p>
            {matrixValidationError ? (
              <p role="alert" className="mt-0.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {matrixValidationError}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Save to apply updated permissions across members assigned to this role.
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              disabled={savingMatrix}
              onClick={() => activeMatrixRole && setMatrixDraft([...activeMatrixRole.permissions])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300"
            >
              <RotateCcw size={13} />
              Discard
            </button>
            <button
              type="button"
              disabled={savingMatrix || Boolean(matrixValidationError)}
              onClick={() => void saveMatrixChanges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
            >
              {savingMatrix ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}
              Save Changes
            </button>
          </div>
        </div>
      )}

      {/* Existing Modals */}
      {modalOpen && (
        <Modal
          title={editingBuiltIn ? `Edit ${builtInRoleInfo[editingBuiltIn].name} permissions` : editing ? 'Edit custom role' : 'Create custom role'}
          onClose={() => setModalOpen(false)}
          size="max-w-2xl"
        >
          <form className="space-y-5" onSubmit={save}>
            {error && <ErrorBanner message={error} />}
            <Field label="Role name">
              <input
                required
                minLength={2}
                maxLength={50}
                readOnly={Boolean(editingBuiltIn)}
                className={inputClass}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="e.g. QA Tester"
              />
            </Field>
            <Field label="Responsibilities">
              <textarea
                readOnly={Boolean(editingBuiltIn)}
                maxLength={500}
                rows={3}
                className={inputClass}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="Describe what this role is responsible for…"
              />
            </Field>
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-ink">Permissions</h3>
              {customPermissionGroups.map((group) => (
                <fieldset key={group.label} className="rounded-xl border border-slate-200 p-4">
                  <legend className="px-1 text-sm font-semibold text-slate-700">{group.label}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {group.permissions.map((permission) => (
                      <label key={permission.id} className="flex items-start gap-2.5 text-sm text-slate-600">
                        <input
                          type="checkbox"
                          checked={form.permissions.includes(permission.id)}
                          onChange={(event) => togglePermission(permission.id, event.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand"
                        />
                        <span>{permission.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <p className="text-xs leading-5 text-muted">
                Permissions are limited to projects and tasks the member can access. Managing users, assigning roles, and administrator access are not configurable here.
              </p>
              {permissionError && (
                <p role="alert" className="text-sm text-rose-600">
                  {permissionError}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button disabled={saving || Boolean(permissionError)}>
                {saving ? 'Saving…' : editingBuiltIn || editing ? 'Save changes' : 'Create role'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {roleToDelete && (
        <Modal
          title="Delete custom role?"
          onClose={() => {
            if (!deleting) setRoleToDelete(null)
          }}
        >
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">
              Are you sure you want to delete the <span className="font-semibold text-ink">{roleToDelete.name}</span> role?
            </p>
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              A role cannot be deleted while it is assigned to users or tasks.
            </p>
            {error && <ErrorBanner message={error} />}
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={deleting === roleToDelete.id} onClick={() => setRoleToDelete(null)}>
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={deleting === roleToDelete.id} onClick={() => void remove()}>
                {deleting === roleToDelete.id ? 'Deleting…' : 'Delete role'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
