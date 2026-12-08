import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Users } from 'lucide-react'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal, StatusPill } from '../components/ui'
import { supabase } from '../lib/supabase'
import type { CustomRole, Profile, Role } from '../types'

export function UsersPage() {
  const [users, setUsers] = useState<Profile[]>([])
  const [roles, setRoles] = useState<CustomRole[]>([])
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviting, setInviting] = useState(false)

  const load = async () => {
    const [userResult, roleResult] = await Promise.all([
      supabase.from('profiles').select('*, custom_role:custom_roles!profiles_custom_role_id_fkey(id, name, description, permissions)').order('created_at', { ascending: false }),
      supabase.from('custom_roles').select('*').order('name'),
    ])
    if (userResult.error || roleResult.error) setError(userResult.error?.message ?? roleResult.error?.message ?? 'Unable to load team roles.')
    setUsers((userResult.data ?? []) as Profile[])
    setRoles((roleResult.data ?? []) as CustomRole[])
    setLoading(false)
  }
  useEffect(() => { load().catch((loadError: Error) => { setError(loadError.message); setLoading(false) }) }, [])

  const updateRole = async (person: Profile, selectedRole: string) => {
    const customRoleId = selectedRole.startsWith('custom:') ? selectedRole.slice('custom:'.length) : null
    const role = customRoleId ? 'developer' : selectedRole as Role
    if (person.role === role && person.custom_role_id === customRoleId) return
    setSaving(person.id); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('profiles').update({ role, custom_role_id: customRoleId }).eq('id', person.id)
    if (updateError) setError(updateError.message)
    else {
      const custom_role = roles.find((item) => item.id === customRoleId)
      setUsers((current) => current.map((user) => user.id === person.id ? { ...user, role, custom_role_id: customRoleId, custom_role } : user))
      setNotice(`${person.full_name}'s role updated. They may need to refresh TeamFlow to see the change.`)
    }
    setSaving(null)
  }
  const invite = async (event: React.FormEvent) => {
    event.preventDefault(); setInviting(true); setError(''); setNotice('')
    const { error: inviteError } = await supabase.functions.invoke('invite-user', { body: { full_name: inviteName.trim(), email: inviteEmail.trim() } })
    if (inviteError) setError(inviteError.message)
    else { setInviteOpen(false); setInviteName(''); setInviteEmail(''); setNotice('Invitation sent successfully.'); await load() }
    setInviting(false)
  }
  const visible = useMemo(() => users.filter((person) => {
    const selectedRole = person.custom_role_id ? `custom:${person.custom_role_id}` : person.role
    return (!roleFilter || selectedRole === roleFilter) && `${person.full_name} ${person.email}`.toLowerCase().includes(query.toLowerCase())
  }), [users, roleFilter, query])
  if (loading) return <Loading label="Loading team members…" />
  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-brand">Workspace administration</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Team members</h1><p className="mt-2 text-sm text-muted">Manage member roles and access to your workspace.</p></div><Button onClick={() => setInviteOpen(true)}><Plus size={17} /> Invite member</Button></div>
    {error && <ErrorBanner message={error} />}
    {notice && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center"><div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email…" className={`${inputClass} pl-9`} /></div><select className={`${inputClass} sm:max-w-52`} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}><option value="">All roles</option><option value="admin">Admin</option><option value="manager">Manager</option><option value="developer">Developer</option>{roles.map((role) => <option key={role.id} value={`custom:${role.id}`}>{role.name}</option>)}</select><span className="text-sm text-muted">{visible.length} members</span></div>
    {!visible.length ? <EmptyState title="No team members found" description="Try changing your search or role filter." /> :
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="hidden grid-cols-[minmax(220px,1.3fr)_minmax(200px,1fr)_160px_120px] gap-4 border-b border-slate-100 bg-slate-50/80 px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 md:grid lg:grid-cols-[minmax(220px,1.3fr)_minmax(200px,1fr)_190px_120px]"><span>Member</span><span>Email</span><span>Role</span><span>Joined</span></div>
        <div className="divide-y divide-slate-100">{visible.map((person) => <div key={person.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(220px,1.3fr)_minmax(200px,1fr)_160px_120px] md:items-center md:gap-4 md:px-6 lg:grid-cols-[minmax(220px,1.3fr)_minmax(200px,1fr)_190px_120px]">
          <div className="flex items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-pale text-sm font-bold text-brand">{person.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() ?? '?'}</div><div><p className="font-semibold text-ink">{person.full_name}</p><p className="text-xs text-muted md:hidden">{person.email}</p></div></div>
          <p className="hidden truncate text-sm text-muted md:block">{person.email}</p>
          <div className="flex min-w-0 flex-wrap items-center gap-2"><select aria-label={`Role for ${person.full_name}`} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-brand" value={person.custom_role_id ? `custom:${person.custom_role_id}` : person.role} disabled={saving === person.id} onChange={(e) => updateRole(person, e.target.value)}><option value="developer">Developer</option><option value="manager">Manager</option><option value="admin">Admin</option>{roles.map((role) => <option key={role.id} value={`custom:${role.id}`}>{role.name}</option>)}</select><StatusPill status={person.custom_role?.name ?? person.role} /></div>
          <p className="whitespace-nowrap text-xs text-muted md:text-sm">{new Date(person.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
        </div>)}</div>
        {users.length === 0 && <div className="p-8"><EmptyState title="No registered members" description="New users who register will appear here." /></div>}
      </div>}
    <div className="flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800"><Users className="mt-0.5 shrink-0" size={18} /><p>New users register as developers. Only administrators can assign built-in or custom roles; database policies enforce each role’s permissions.</p></div>
    {inviteOpen && <Modal title="Invite a team member" onClose={() => setInviteOpen(false)}>
      <form className="space-y-4" onSubmit={invite}>
        <p className="text-sm leading-6 text-muted">Send a secure email invitation. New accounts are always created with the developer role.</p>
        {error && <ErrorBanner message={error} />}
        <Field label="Full name"><input required maxLength={100} className={inputClass} value={inviteName} onChange={(event) => setInviteName(event.target.value)} placeholder="Jordan Lee" /></Field>
        <Field label="Email address"><input required type="email" maxLength={254} className={inputClass} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="jordan@company.com" /></Field>
        <div className="flex justify-end gap-3 pt-2"><Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>Cancel</Button><Button disabled={inviting}>{inviting ? 'Sending…' : 'Send invitation'}</Button></div>
      </form>
    </Modal>}
  </div>
}
