import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Activity, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { getSupabaseErrorMessage, supabase, isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../contexts/useAuth'
import { Button, ErrorBanner, Field, inputClass } from '../components/ui'

function AuthShell({ children, eyebrow, title, description }: { children: React.ReactNode; eyebrow: string; title: string; description: string }) {
  return <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
    <section className="relative hidden overflow-hidden bg-[#222148] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-36 -top-32 h-[440px] w-[440px] rounded-full border border-white/10" />
      <div className="absolute -right-16 -top-12 h-[280px] w-[280px] rounded-full border border-white/10" />
      <div className="relative flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand"><Activity size={21} /></span><span className="text-xl font-extrabold">team<span className="text-indigo-300">flow</span></span></div>
      <div className="relative max-w-lg pb-16">
        <p className="mb-5 text-sm font-bold uppercase tracking-[.18em] text-indigo-300">A better way to work</p>
        <h2 className="text-5xl font-bold leading-[1.14] tracking-tight">Bring your team’s best work together.</h2>
        <p className="mt-6 max-w-md text-base leading-7 text-indigo-100/70">Plan projects, keep priorities clear, and make progress visible — all in one calm workspace.</p>
        <div className="mt-10 flex items-center gap-3 text-sm text-indigo-100/80"><CheckCircle2 size={17} className="text-emerald-300" /> Built for focused, collaborative teams</div>
      </div>
      <p className="relative text-xs text-indigo-100/40">© 2026 TeamFlow. Your work, in sync.</p>
    </section>
    <section className="flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-[410px]">
        <div className="mb-10 flex items-center gap-3 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white"><Activity size={21} /></span><span className="text-xl font-extrabold">team<span className="text-brand">flow</span></span></div>
        <p className="text-sm font-bold text-brand">{eyebrow}</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">{title}</h1><p className="mt-2 text-sm leading-6 text-muted">{description}</p>
        {!isSupabaseConfigured && <div className="mt-6"><ErrorBanner message="Connect Supabase to get started. Copy .env.example to .env.local and add your project URL and anon key." /></div>}
        <div className="mt-8">{children}</div>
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
  return <AuthShell eyebrow="Welcome back" title="Sign in to TeamFlow" description="Enter your details to access your workspace.">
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
  return <AuthShell eyebrow="Start collaborating" title="Create your account" description="Set up your profile to join your team's workspace.">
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
  return <AuthShell eyebrow="Account recovery" title="Reset your password" description="We'll send a secure password reset link to your email.">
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
  return <AuthShell eyebrow="Almost there" title="Choose a new password" description="Use at least 8 characters for your new password.">
    <form onSubmit={submit} className="space-y-5">{error && <ErrorBanner message={error} />}<Field label="New password"><input required minLength={8} type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} /></Field><Button className="w-full py-3" disabled={busy || !isSupabaseConfigured}>{busy ? 'Updating…' : 'Update password'}</Button></form>
    <Link className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-muted hover:text-ink" to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
  </AuthShell>
}
