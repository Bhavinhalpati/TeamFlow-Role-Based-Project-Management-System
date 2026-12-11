import { useEffect, useMemo, useState } from 'react'
import { FolderKanban, LoaderCircle, Plus, Search, ShieldCheck, Users } from 'lucide-react'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal } from '../components/ui'
import { normalizeRole } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { CustomRole, Profile, Role } from '../types'

type ProjectRow = { id: string; manager_id: string }
type MembershipRow = { project_id: string; user_id: string }

const ROLE_TABS = [
  { id: '', label: 'All Members' },
  { id: 'admin', label: 'Admins' },
  { id: 'manager', label: 'Project Managers' },
  { id: 'developer', label: 'Developers' },
]

function getInitials(name: string | null | undefined) {
  if (!name?.trim()) return '?'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()
}

function UserRoleBadge({ person }: { person: Profile }) {
  if (person.custom_role_id && person.custom_role?.name) {
    return (
      <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-200">
        {person.custom_role.name}
      </span>
    )
  }
  const map: Record<Role, { label: string; className: string }> = {
    admin: {
      label: 'Administrator',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
    },
    manager: {
      label: 'Project Manager',
      className: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200',
    },
    developer: {
      label: 'Developer',
      className: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300',
    },
  }
  const { label, className } = map[normalizeRole(person.role)]
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${className}`}>
      {label}
    </span>
  )
}

export function UsersPage() {
  const [users, setUsers] = useState<Profile[]>([])
  const [roles, setRoles] = useState<CustomRole[]>([])
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [memberships, setMemberships] = useState<MembershipRow[]>([])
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
    const [userResult, roleResult, projectResult, memberResult] = await Promise.all([
      supabase
        .from('profiles')
        .select('*, custom_role:custom_roles!profiles_custom_role_id_fkey(id, name, description, permissions)')
        .order('created_at', { ascending: false }),
      supabase.from('custom_roles').select('*').order('name'),
      supabase.from('projects').select('id, manager_id'),
      supabase.from('project_members').select('project_id, user_id'),
    ])
    if (userResult.error || roleResult.error) {
      setError(userResult.error?.message ?? roleResult.error?.message ?? 'Unable to load team roles.')
    }
    setUsers((userResult.data ?? []) as Profile[])
    setRoles((roleResult.data ?? []) as CustomRole[])
    if (!projectResult.error) setProjects((projectResult.data ?? []) as ProjectRow[])
    if (!memberResult.error) setMemberships((memberResult.data ?? []) as MembershipRow[])
    setLoading(false)
  }

  // eslint-disable-next-line react/set-state-in-effect -- State is updated after the Supabase requests complete.
  useEffect(() => { load().catch((loadError: Error) => { setError(loadError.message); setLoading(false) }) }, [])

  const updateRole = async (person: Profile, selectedRole: string) => {
    const customRoleId = selectedRole.startsWith('custom:') ? selectedRole.slice('custom:'.length) : null
    const role = customRoleId ? 'developer' : (selectedRole as Role)
    if (person.role === role && person.custom_role_id === customRoleId) return
    setSaving(person.id)
    setError('')
    setNotice('')
    const { error: updateError } = await supabase.from('profiles').update({ role, custom_role_id: customRoleId }).eq('id', person.id)
    if (updateError) setError(updateError.message)
    else {
      const custom_role = roles.find((item) => item.id === customRoleId)
      setUsers((current) => current.map((user) => (user.id === person.id ? { ...user, role, custom_role_id: customRoleId, custom_role } : user)))
      setNotice(`${person.full_name || person.email}'s role updated. They may need to refresh TeamFlow to see the change.`)
    }
    setSaving(null)
  }

  const invite = async (event: React.FormEvent) => {
    event.preventDefault()
    setInviting(true)
    setError('')
    setNotice('')
    const { error: inviteError } = await supabase.functions.invoke('invite-user', {
      body: { full_name: inviteName.trim(), email: inviteEmail.trim() },
    })
    if (inviteError) setError(inviteError.message)
    else {
      setInviteOpen(false)
      setInviteName('')
      setInviteEmail('')
      setNotice('Invitation sent successfully.')
      await load()
    }
    setInviting(false)
  }

  const projectCountByUser = useMemo(() => {
    const map = new Map<string, number>()
    for (const user of users) {
      if (normalizeRole(user.role) === 'admin') {
        map.set(user.id, projects.length)
        continue
      }
      const projectIds = new Set<string>()
      for (const project of projects) {
        if (project.manager_id === user.id) projectIds.add(project.id)
      }
      for (const member of memberships) {
        if (member.user_id === user.id) projectIds.add(member.project_id)
      }
      map.set(user.id, projectIds.size)
    }
    return map
  }, [memberships, projects, users])

  const tabCounts = useMemo(
    () => ({
      '': users.length,
      admin: users.filter((person) => normalizeRole(person.role) === 'admin').length,
      manager: users.filter((person) => !person.custom_role_id && normalizeRole(person.role) === 'manager').length,
      developer: users.filter((person) => !person.custom_role_id && normalizeRole(person.role) === 'developer').length,
    }),
    [users],
  )

  const visible = useMemo(
    () =>
      users.filter((person) => {
        const selectedRole = person.custom_role_id ? `custom:${person.custom_role_id}` : normalizeRole(person.role)
        return (!roleFilter || selectedRole === roleFilter) && `${person.full_name ?? ''} ${person.email}`.toLowerCase().includes(query.toLowerCase())
      }),
    [users, roleFilter, query],
  )

  if (loading) return <Loading label="Loading team members…" />

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Team members
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Manage workspace seats, assign roles, and review project membership.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 sm:self-auto dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
        >
          <Plus size={16} strokeWidth={2.4} /> Invite member
        </button>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm xl:flex-row xl:items-center xl:justify-between dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        <div role="tablist" aria-label="Filter members by role" className="flex flex-wrap items-center gap-1.5">
          {ROLE_TABS.map((tab) => {
            const active = roleFilter === tab.id
            const count = tabCounts[tab.id as keyof typeof tabCounts] ?? 0
            return (
              <button
                key={tab.id || 'all'}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRoleFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0F172A] text-white shadow-xs dark:bg-white dark:text-[#050507]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-[#050507]' : 'bg-slate-100 text-slate-500 dark:bg-[#0E0E12] dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}

          {roles.length > 0 && (
            <select
              aria-label="Filter by custom role"
              value={roleFilter.startsWith('custom:') ? roleFilter : ''}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300"
            >
              <option value="">Custom roles…</option>
              {roles.map((role) => (
                <option key={role.id} value={`custom:${role.id}`}>
                  {role.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search members by name or email"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or email…"
              className={`${inputClass} py-2 pl-9 text-xs`}
            />
          </div>
          <span className="shrink-0 text-xs font-medium text-slate-500">
            <strong className="text-slate-900 dark:text-white">{visible.length}</strong> shown
          </span>
        </div>
      </div>

      {/* Members Enterprise Table */}
      {!visible.length ? (
        <EmptyState title="No team members found" description="Try changing your search or role filter." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                <tr>
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Email</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Projects</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Change role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                {visible.map((person) => {
                  const assignedProjects = projectCountByUser.get(person.id) ?? 0
                  const isUpdating = saving === person.id
                  return (
                    <tr key={person.id} className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.05]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {person.avatar_url ? (
                            <img
                              src={person.avatar_url}
                              alt={person.full_name}
                              className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                            />
                          ) : (
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                              {getInitials(person.full_name)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 dark:text-white">{person.full_name}</p>
                            <p className="text-[11px] text-slate-400">
                              Joined {new Date(person.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">{person.email}</td>
                      <td className="px-4 py-3.5">
                        <UserRoleBadge person={person} />
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                          <FolderKanban size={12} className="text-slate-400" />
                          {assignedProjects}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {isUpdating && <LoaderCircle size={14} className="animate-spin text-indigo-600" />}
                          <select
                            aria-label={`Role for ${person.full_name}`}
                            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200"
                            value={person.custom_role_id ? `custom:${person.custom_role_id}` : normalizeRole(person.role)}
                            disabled={isUpdating}
                            onChange={(e) => updateRole(person, e.target.value)}
                          >
                            <option value="developer">Developer</option>
                            <option value="manager">Project Manager</option>
                            <option value="admin">Administrator</option>
                            {roles.map((role) => (
                              <option key={role.id} value={`custom:${role.id}`}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {users.length === 0 && (
            <div className="p-8">
              <EmptyState title="No registered members" description="New users who register will appear here." />
            </div>
          )}
        </div>
      )}

      <div className="flex items-start gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs leading-5 text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
        <ShieldCheck className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-300" size={17} />
        <p>
          New users register as developers by default. Only administrators can assign built-in or custom roles; database policies enforce every role’s permissions.
        </p>
      </div>

      {inviteOpen && (
        <Modal title="Invite a team member" onClose={() => setInviteOpen(false)}>
          <form className="space-y-4" onSubmit={invite}>
            <p className="text-sm leading-6 text-muted">
              Send a secure email invitation. New accounts are always created with the developer role.
            </p>
            {error && <ErrorBanner message={error} />}
            <Field label="Full name">
              <input
                required
                maxLength={100}
                className={inputClass}
                value={inviteName}
                onChange={(event) => setInviteName(event.target.value)}
                placeholder="Jordan Lee"
              />
            </Field>
            <Field label="Email address">
              <input
                required
                type="email"
                maxLength={254}
                className={inputClass}
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="jordan@company.com"
              />
            </Field>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button disabled={inviting}>
                {inviting ? (
                  <>
                    <LoaderCircle size={15} className="animate-spin" /> Sending…
                  </>
                ) : (
                  <>
                    <Users size={15} /> Send invitation
                  </>
                )}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
