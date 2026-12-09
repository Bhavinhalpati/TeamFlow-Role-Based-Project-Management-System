import { useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { customPermissionGroups } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { BuiltInRole, BuiltInRolePermissions, CustomPermission, CustomRole } from '../types'

const emptyRole = { name: '', description: '', permissions: [] as CustomPermission[] }

function validatePermissions(permissions: CustomPermission[]) {
  const includes = (permission: CustomPermission) => permissions.includes(permission)
  const taskPermissions = permissions.some((permission) => permission.startsWith('tasks.') || permission.startsWith('comments.') || permission.startsWith('attachments.'))
  if (taskPermissions && !includes('tasks.view')) return 'Task and collaboration permissions require View tasks.'
  if (includes('tasks.view') && !includes('projects.view')) return 'View tasks requires View projects.'
  if (includes('tasks.create') && !includes('tasks.manage')) return 'Create tasks requires Manage tasks.'
  if ((includes('tasks.delete') || includes('tasks.assign')) && !includes('tasks.manage')) return 'Delete and assign tasks require Manage tasks.'
  if (includes('tasks.assign') && !includes('team.view')) return 'Assign tasks requires View project teammates.'
  if (includes('tasks.claim') && !includes('tasks.update_status')) return 'Claim tasks requires Update task status.'
  return ''
}

const permissionLabels = new Map<CustomPermission, string>(customPermissionGroups.flatMap((group) => group.permissions.map((permission): [CustomPermission, string] => [permission.id, permission.label])))
const builtInRoleInfo: Record<BuiltInRole, { name: string; description: string }> = {
  manager: { name: 'Project manager', description: 'Built-in role for managing assigned projects and coordinating team delivery.' },
  developer: { name: 'Developer', description: 'Built-in role for completing assigned work and collaborating with the project team.' },
}

export function RolesPage() {
  const { profile } = useAuth()
  const [roles, setRoles] = useState<CustomRole[]>([])
  const [builtInRoles, setBuiltInRoles] = useState<BuiltInRolePermissions[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CustomRole | null>(null)
  const [editingBuiltIn, setEditingBuiltIn] = useState<BuiltInRole | null>(null)
  const [form, setForm] = useState(emptyRole)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = async () => {
    const [customResult, builtInResult] = await Promise.all([
      supabase.from('custom_roles').select('*').order('name'),
      supabase.from('built_in_role_permissions').select('role, permissions, updated_at').order('role'),
    ])
    if (customResult.error || builtInResult.error) setError(customResult.error?.message ?? builtInResult.error?.message ?? 'Unable to load roles.')
    setRoles((customResult.data ?? []) as CustomRole[])
    setBuiltInRoles((builtInResult.data ?? []) as BuiltInRolePermissions[])
    setLoading(false)
  }

  useEffect(() => { load().catch((loadError: Error) => { setError(loadError.message); setLoading(false) }) }, [])

  const permissionError = useMemo(() => validatePermissions(form.permissions), [form.permissions])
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
    setForm({ name: role.name, description: role.description, permissions: [...role.permissions] })
    setError('')
    setModalOpen(true)
  }
  const openEditBuiltIn = (role: BuiltInRolePermissions) => {
    setEditing(null)
    setEditingBuiltIn(role.role)
    setForm({ name: builtInRoleInfo[role.role].name, description: builtInRoleInfo[role.role].description, permissions: [...role.permissions] })
    setError('')
    setModalOpen(true)
  }
  const togglePermission = (permission: CustomPermission, enabled: boolean) => {
    setForm((current) => ({
      ...current,
      permissions: enabled
        ? [...new Set([...current.permissions, permission])]
        : current.permissions.filter((item) => item !== permission),
    }))
  }
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editingBuiltIn && ['admin', 'administrator', 'manager', 'project manager', 'developer'].includes(form.name.trim().toLowerCase())) {
      setError('Choose a name that does not conflict with a built-in role.')
      return
    }
    if (permissionError) { setError(permissionError); return }
    setSaving(true); setError(''); setNotice('')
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
        setNotice(editingBuiltIn ? `${builtInRoleInfo[editingBuiltIn].name} permissions updated.` : editing ? 'Role updated.' : 'Role created.')
        await load()
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this role.')
    } finally {
      setSaving(false)
    }
  }
  const remove = async (role: CustomRole) => {
    if (!window.confirm(`Delete the “${role.name}” role? It cannot be deleted while assigned to users or tasks.`)) return
    setDeleting(role.id); setError(''); setNotice('')
    try {
      const { error: deleteError } = await supabase.from('custom_roles').delete().eq('id', role.id)
      if (deleteError) setError(deleteError.message)
      else { setNotice(`${role.name} deleted.`); await load() }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this role.')
    } finally {
      setDeleting(null)
    }
  }

  if (loading) return <Loading label="Loading roles…" />
  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h1 className="text-[1.65rem] leading-8 font-semibold tracking-tight text-ink">Roles &amp; permissions</h1>
        <p className="mt-2 text-sm text-muted">Create custom responsibilities for project teams. Admin access stays reserved for administrators.</p>
      </div>
      <Button onClick={openNew}><Plus size={17} /> Create role</Button>
    </div>
    {error && <ErrorBanner message={error} />}
    {notice && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
    {!roles.length && !builtInRoles.length ? <EmptyState title="No roles found" description="Create a custom role or check that the role-permission migration has been applied." action={<Button onClick={openNew}><Plus size={16} /> Create a role</Button>} /> :
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {builtInRoles.map((role) => <article key={role.role} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><ShieldCheck size={19} /></span>
              <div className="min-w-0"><h2 className="font-bold text-ink">{builtInRoleInfo[role.role].name}</h2><p className="mt-1 text-sm text-muted">{builtInRoleInfo[role.role].description}</p><p className="mt-2 text-xs font-semibold uppercase tracking-wide text-blue-700">Built-in role</p></div>
            </div>
            <button aria-label={`Edit ${builtInRoleInfo[role.role].name} permissions`} onClick={() => openEditBuiltIn(role)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand"><Pencil size={15} /></button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {role.permissions.length ? role.permissions.map((permission) => <span key={permission} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{permissionLabels.get(permission) ?? permission}</span>) : <span className="text-xs text-muted">No permissions configured</span>}
          </div>
        </article>)}
        {roles.map((role) => <article key={role.id} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600"><ShieldCheck size={19} /></span>
              <div className="min-w-0"><h2 className="font-bold text-ink">{role.name}</h2><p className="mt-1 text-sm text-muted">{role.description || 'No responsibility description provided.'}</p></div>
            </div>
            <div className="flex shrink-0 gap-1">
              <button aria-label={`Edit ${role.name}`} onClick={() => openEdit(role)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand"><Pencil size={15} /></button>
              <button aria-label={`Delete ${role.name}`} disabled={deleting === role.id} onClick={() => remove(role)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 size={15} /></button>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {role.permissions.length ? role.permissions.map((permission) => <span key={permission} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{permissionLabels.get(permission) ?? permission}</span>) : <span className="text-xs text-muted">No permissions configured</span>}
          </div>
        </article>)}
      </div>}
    {modalOpen && <Modal title={editingBuiltIn ? `Edit ${builtInRoleInfo[editingBuiltIn].name} permissions` : editing ? 'Edit custom role' : 'Create custom role'} onClose={() => setModalOpen(false)} size="max-w-2xl">
      <form className="space-y-5" onSubmit={save}>
        {error && <ErrorBanner message={error} />}
        <Field label="Role name"><input required minLength={2} maxLength={50} readOnly={Boolean(editingBuiltIn)} className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. QA Tester" /></Field>
        <Field label="Responsibilities"><textarea readOnly={Boolean(editingBuiltIn)} maxLength={500} rows={3} className={inputClass} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Describe what this role is responsible for…" /></Field>
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-ink">Permissions</h3>
          {customPermissionGroups.map((group) => <fieldset key={group.label} className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-700">{group.label}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {group.permissions.map((permission) => <label key={permission.id} className="flex items-start gap-2.5 text-sm text-slate-600">
                <input type="checkbox" checked={form.permissions.includes(permission.id)} onChange={(event) => togglePermission(permission.id, event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand" />
                <span>{permission.label}</span>
              </label>)}
            </div>
          </fieldset>)}
          <p className="text-xs leading-5 text-muted">Permissions are limited to projects and tasks the member can access. Managing users, assigning roles, and administrator access are not configurable here.</p>
          {permissionError && <p role="alert" className="text-sm text-rose-600">{permissionError}</p>}
        </div>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button disabled={saving || Boolean(permissionError)}>{saving ? 'Saving…' : editingBuiltIn || editing ? 'Save changes' : 'Create role'}</Button>
        </div>
      </form>
    </Modal>}
  </div>
}
