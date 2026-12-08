import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button, ErrorBanner, Field, inputClass } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { supabase } from '../lib/supabase'
import { getRoleName } from '../lib/permissions'

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth()
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!profile) return
    setBusy(true); setError(''); setSaved(false)
    const { error: updateError } = await supabase.from('profiles').update({ full_name: fullName.trim() }).eq('id', profile.id)
    if (updateError) setError(updateError.message)
    else { await refreshProfile(); setSaved(true) }
    setBusy(false)
  }
  return <div className="mx-auto max-w-2xl space-y-7">
    <div><p className="text-sm font-semibold text-brand">Your account</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Profile settings</h1><p className="mt-2 text-sm text-muted">Manage your personal information.</p></div>
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-100 bg-white p-6 shadow-card sm:p-8">
      {error && <ErrorBanner message={error} />}{saved && <div role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700"><CheckCircle2 size={17} /> Profile updated.</div>}
      <Field label="Full name"><input required maxLength={100} className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
      <Field label="Email"><input disabled className={`${inputClass} bg-slate-50`} value={profile?.email ?? ''} /></Field>
      <Field label="Role"><input disabled className={`${inputClass} bg-slate-50`} value={getRoleName(profile)} /></Field>
      <div className="flex justify-end"><Button disabled={busy || fullName.trim() === profile?.full_name}>{busy ? 'Saving…' : 'Save changes'}</Button></div>
    </form>
  </div>
}
