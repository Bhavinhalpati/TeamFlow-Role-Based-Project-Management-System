import { useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
} from 'lucide-react'
import { ErrorBanner, Field } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { useTheme } from '../contexts/useTheme'
import { customPermissionGroups, getRoleName, hasPermission } from '../lib/permissions'
import { supabase } from '../lib/supabase'

type SettingsTab = 'general' | 'security' | 'preferences'

const settingsTabs: { id: SettingsTab; label: string; description: string; icon: typeof User }[] = [
  { id: 'general', label: 'General Profile', description: 'Personal details & photo', icon: User },
  { id: 'security', label: 'Security & Password', description: 'Password & account access', icon: Lock },
  { id: 'preferences', label: 'Workspace Preferences', description: 'Theme & role scope', icon: SlidersHorizontal },
]

const iconInputClass =
  'w-full rounded-xl border border-slate-300/90 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 dark:text-white outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-white dark:disabled:bg-[#151f2d]'

function getInitials(name: string | null | undefined) {
  if (!name?.trim()) return 'TF'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function resizeAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Unable to read the selected image file.'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('Selected file is not a valid image.'))
      image.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d')
        if (!context) {
          reject(new Error('Unable to process the selected image.'))
          return
        }
        const minSide = Math.min(image.width, image.height)
        const sx = (image.width - minSide) / 2
        const sy = (image.height - minSide) / 2
        context.drawImage(image, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [activeTab, setActiveTab] = useState<SettingsTab>('general')

  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordBusy, setPasswordBusy] = useState(false)

  const enabledPermissionsCount = customPermissionGroups.flatMap((group) => group.permissions).filter((perm) =>
    hasPermission(profile, perm.id),
  ).length
  const totalPermissionsCount = customPermissionGroups.flatMap((group) => group.permissions).length
  const roleName = getRoleName(profile) || 'Member'
  const profileDirty = fullName.trim() !== (profile?.full_name ?? '') || avatarUrl !== (profile?.avatar_url ?? null)

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please choose a PNG, JPG, or WebP image.')
      event.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Avatar images must be 5 MB or smaller.')
      event.target.value = ''
      return
    }
    setError('')
    setSaved('')
    try {
      const dataUrl = await resizeAvatarDataUrl(file)
      setAvatarUrl(dataUrl)
    } catch (resizeError) {
      setError(resizeError instanceof Error ? resizeError.message : 'Unable to process image.')
    } finally {
      event.target.value = ''
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!profile) return
    setBusy(true)
    setError('')
    setSaved('')
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), avatar_url: avatarUrl })
      .eq('id', profile.id)
    if (updateError) setError(updateError.message)
    else {
      await refreshProfile()
      setSaved('Profile updated.')
    }
    setBusy(false)
  }

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault()
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setPasswordBusy(true)
    setError('')
    setSaved('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) setError(updateError.message)
      else {
        setNewPassword('')
        setConfirmPassword('')
        setSaved('Password updated successfully.')
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update password.')
    } finally {
      setPasswordBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
          Profile &amp; workspace settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Manage your identity, account security, and workspace preferences.
        </p>
      </div>

      {/* Polished Profile Header Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile?.full_name ?? 'Profile avatar'}
                  className="h-20 w-20 rounded-2xl border border-slate-200 object-cover shadow-xs dark:border-white/[0.08]"
                />
              ) : (
                <div className="grid h-20 w-20 place-items-center rounded-2xl bg-gradient-to-br from-[#14233b] to-[#233b64] text-xl font-bold text-white shadow-sm">
                  {getInitials(fullName || profile?.full_name)}
                </div>
              )}
              <label
                htmlFor="profile-avatar-upload"
                title="Upload profile photo"
                className="absolute -bottom-1.5 -right-1.5 grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200 dark:hover:border-white/[0.18] dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <Camera size={14} />
                <input
                  id="profile-avatar-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => void handleAvatarChange(event)}
                />
              </label>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  {profile?.full_name || 'Team member'}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-200">
                  <ShieldCheck size={12} />
                  {roleName}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{profile?.email}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <label
                  htmlFor="profile-avatar-upload-btn"
                  className="cursor-pointer rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200"
                >
                  Upload photo
                  <input
                    id="profile-avatar-upload-btn"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(event) => void handleAvatarChange(event)}
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarUrl(null)
                      setSaved('')
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 size={12} />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-white/[0.08] dark:bg-[#0E0E12]">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Role &amp; Permissions</p>
            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{roleName}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {enabledPermissionsCount} of {totalPermissionsCount} workspace permissions active
            </p>
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} />}
      {saved && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          <CheckCircle2 size={17} /> {saved}
        </div>
      )}

      {/* Two-Column Tabbed Settings Layout */}
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
          {settingsTabs.map((tab) => {
            const TabIcon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(tab.id)
                  setError('')
                  setSaved('')
                }}
                className={`flex min-w-44 items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition lg:min-w-0 ${
                  active
                    ? 'border-indigo-200 bg-white text-slate-900 dark:text-white shadow-xs dark:border-indigo-700 dark:bg-[#0A0A0D] dark:text-white'
                    : 'border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-white dark:text-slate-300 dark:hover:bg-[#182230]/60'
                }`}
              >
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                    active
                      ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'bg-slate-100 text-slate-500 dark:bg-[#0E0E12] dark:text-slate-400'
                  }`}
                >
                  <TabIcon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold">{tab.label}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-400">{tab.description}</span>
                </span>
              </button>
            )
          })}
        </nav>

        <div className="min-w-0">
          {activeTab === 'general' && (
            <form onSubmit={submit} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
              <div className="border-b border-slate-200/80 px-6 py-4 dark:border-white/[0.08]">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">General Profile</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Update your display name and profile photo visible to teammates.
                </p>
              </div>

              <div className="space-y-5 p-6">
                <Field label="Full name">
                  <div className="relative">
                    <User size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      maxLength={100}
                      className={iconInputClass}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                </Field>

                <Field label="Email address">
                  <div className="relative">
                    <Mail size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input disabled className={iconInputClass} value={profile?.email ?? ''} />
                  </div>
                </Field>

                <Field label="Assigned role">
                  <div className="relative">
                    <ShieldCheck size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-500" />
                    <input disabled className={iconInputClass} value={roleName} />
                  </div>
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/70 px-6 py-4 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {profileDirty ? 'You have unsaved profile changes.' : 'All profile details are up to date.'}
                </span>
                <button
                  type="submit"
                  disabled={busy || !profileDirty}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
                >
                  {busy && <LoaderCircle size={14} className="animate-spin" />}
                  {busy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <form onSubmit={submitPassword} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
              <div className="border-b border-slate-200/80 px-6 py-4 dark:border-white/[0.08]">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Security &amp; Password</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Update your password to keep your TeamFlow account secure.
                </p>
              </div>

              <div className="space-y-5 p-6">
                <Field label="New password">
                  <div className="relative">
                    <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      minLength={8}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      className={`${iconInputClass} pr-10`}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </Field>

                <Field label="Confirm new password">
                  <div className="relative">
                    <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      minLength={8}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      className={iconInputClass}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/70 px-6 py-4 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                <span className="text-xs text-slate-500 dark:text-slate-400">Minimum 8 characters required.</span>
                <button
                  type="submit"
                  disabled={passwordBusy || !newPassword || !confirmPassword}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
                >
                  {passwordBusy && <LoaderCircle size={14} className="animate-spin" />}
                  {passwordBusy ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'preferences' && (
            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Appearance</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Switch between light and dark mode across your workspace.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => theme === 'dark' && toggleTheme()}
                    className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                      theme === 'light'
                        ? 'border-indigo-300 bg-indigo-50/60 ring-2 ring-indigo-500/15'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-white/[0.08] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-amber-50 text-amber-600">
                      <Sun size={18} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">Light mode</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Crisp light-slate SaaS surface</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => theme === 'light' && toggleTheme()}
                    className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                      theme === 'dark'
                        ? 'border-indigo-400 bg-indigo-950/50 ring-2 ring-indigo-500/25'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-white/[0.08] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                      <Moon size={18} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">Dark mode</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Pitch-black obsidian workspace</p>
                    </div>
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Your Role Permissions</h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Read-only summary of capabilities granted to <span className="font-semibold">{roleName}</span>.
                    </p>
                  </div>
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                    {enabledPermissionsCount} active
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {customPermissionGroups.map((group) => (
                    <div key={group.label} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                      <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                        {group.label}
                      </p>
                      <ul className="space-y-1.5">
                        {group.permissions.map((perm) => {
                          const allowed = hasPermission(profile, perm.id)
                          return (
                            <li key={perm.id} className="flex items-center justify-between gap-2 text-xs">
                              <span className={allowed ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400'}>
                                {perm.label}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  allowed
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200'
                                    : 'bg-slate-200/70 text-slate-400 dark:bg-[#0E0E12]'
                                }`}
                              >
                                {allowed ? 'Allowed' : 'Restricted'}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
