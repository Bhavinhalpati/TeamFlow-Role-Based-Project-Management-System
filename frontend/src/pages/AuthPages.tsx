import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Workflow, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { getSupabaseErrorMessage, supabase, isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../contexts/useAuth'
import { Button, ErrorBanner, Field, inputClass } from '../components/ui'

function AuthShell({ children, title, description }: { children: React.ReactNode; title: string; description: string }) {
  return <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
    <section className="hidden bg-navy-rail p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-white/10"><Workflow size={21} /></span><span className="text-xl font-bold tracking-tight">TeamFlow</span></div>
      <div className="max-w-lg pb-16">
        <h2 className="text-5xl font-bold leading-[1.12] tracking-tight xl:text-6xl">Bring your team’s best work together.</h2>
        <p className="mt-6 max-w-md text-base leading-7 text-slate-200">Plan projects, keep priorities clear, and make progress visible — all in one calm workspace.</p>
        <div className="mt-10 inline-flex items-center gap-3 border-t border-white/20 pt-4 text-sm text-slate-200"><CheckCircle2 size={17} className="text-emerald-300" /> Built for focused, collaborative teams</div>
      </div>
      <p className="text-xs text-slate-400">© 2026 TeamFlow. Your work, in sync.</p>
    </section>
    <section className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10 sm:px-8">
      <div className="w-full max-w-[440px]">
        <div className="mb-8 flex items-center gap-3 lg:hidden"><span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-white"><Workflow size={19} /></span><span className="text-lg font-bold tracking-tight text-ink">TeamFlow</span></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-9">
          <h1 className="text-[1.65rem] leading-8 font-semibold tracking-tight text-ink">{title}</h1><p className="mt-2 text-sm leading-6 text-muted">{description}</p>
          {!isSupabaseConfigured && <div className="mt-6"><ErrorBanner message="Connect Supabase to get started. Copy .env.example to .env.local and add your project URL and anon key." /></div>}
          <div className="mt-8">{children}</div>
        </div>
        <p className="mt-5 text-center text-xs text-slate-400">Secure access to your TeamFlow workspace</p>
      </div>
    </section>
  </main>
}

export function LoginPage() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user && profile) return <Navigate to="/" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) setError(getSupabaseErrorMessage(authError))
      else navigate('/')
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }
  return <AuthShell title="Sign in to TeamFlow" description="Enter your details to access your workspace.">
    <form onSubmit={submit} className="space-y-5">
      {error && <ErrorBanner message={error} />}
      <Field label="Work email"><input required type="email" autoComplete="email" className={inputClass} placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Password"><input required type="password" autoComplete="current-password" className={inputClass} placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <div className="-mt-2 flex justify-end"><Link className="text-sm font-semibold text-brand hover:text-brand-dark" to="/forgot-password">Forgot password?</Link></div>
      <Button className="w-full py-3" disabled={busy || !isSupabaseConfigured}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={16} /></Button>
      <p className="pt-2 text-center text-sm text-muted">New to TeamFlow? <Link to="/register" className="font-semibold text-brand hover:underline">Create an account</Link></p>
    </form>
  </AuthShell>
}

export function RegisterPage() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  if (user && profile) return <Navigate to="/" replace />
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
      if (authError) setError(getSupabaseErrorMessage(authError))
      else if (!data.session) setMessage('Check your email to confirm your account, then sign in.')
      else navigate('/')
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }
  return <AuthShell title="Create your account" description="Set up your profile to join your team's workspace.">
    <form onSubmit={submit} className="space-y-5">
      {error && <ErrorBanner message={error} />}{message && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div>}
      <Field label="Full name"><input required maxLength={100} className={inputClass} placeholder="Alex Morgan" value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
      <Field label="Work email"><input required type="email" autoComplete="email" className={inputClass} placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Password"><input required minLength={8} type="password" autoComplete="new-password" className={inputClass} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <p className="text-xs leading-5 text-muted">New accounts are created as developers. An administrator can assign a different role.</p>
      <Button className="w-full py-3" disabled={busy || !isSupabaseConfigured}>{busy ? 'Creating account…' : 'Create account'}<ArrowRight size={16} /></Button>
      <p className="pt-2 text-center text-sm text-muted">Already have an account? <Link to="/login" className="font-semibold text-brand hover:underline">Sign in</Link></p>
    </form>
  </AuthShell>
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
      if (resetError) setError(getSupabaseErrorMessage(resetError))
      else setSent(true)
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }
  return <AuthShell title="Reset your password" description="We'll send a secure password reset link to your email.">
    {sent ? <div className="rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-700">If an account exists for that email, a reset link is on its way.</div> :
      <form onSubmit={submit} className="space-y-5">{error && <ErrorBanner message={error} />}<Field label="Work email"><input required type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Button className="w-full py-3" disabled={busy || !isSupabaseConfigured}>{busy ? 'Sending…' : 'Send reset link'}</Button></form>}
    <Link className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-muted hover:text-ink" to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
  </AuthShell>
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) setError(getSupabaseErrorMessage(updateError))
      else navigate('/login')
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }
  return <AuthShell title="Choose a new password" description="Use at least 8 characters for your new password.">
    <form onSubmit={submit} className="space-y-5">{error && <ErrorBanner message={error} />}<Field label="New password"><input required minLength={8} type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} /></Field><Button className="w-full py-3" disabled={busy || !isSupabaseConfigured}>{busy ? 'Updating…' : 'Update password'}</Button></form>
    <Link className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-muted hover:text-ink" to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
  </AuthShell>
}
