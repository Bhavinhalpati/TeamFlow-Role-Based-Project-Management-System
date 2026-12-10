import { useEffect, useLayoutEffect, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  User,
  Workflow,
} from 'lucide-react'
import { getSupabaseErrorMessage, supabase, isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../contexts/useAuth'

type PreviewRoleId = 'admin' | 'manager' | 'teammate'

const ROLE_PREVIEW_OPTIONS: {
  id: PreviewRoleId
  role: string
  scope: string
  previewLine: string
  dotClass: string
  badgeClass: string
  barToneClass: string
}[] = [
  {
    id: 'admin',
    role: 'Admin',
    scope: 'Full Access',
    previewLine: 'Admin: Full RBAC Matrix & Audit Logs unlocked',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
    barToneClass: 'text-emerald-300',
  },
  {
    id: 'manager',
    role: 'Project Manager',
    scope: 'Manage Sprints',
    previewLine: 'Project Manager: Sprint Velocity & Workload AI unlocked',
    dotClass: 'bg-indigo-400',
    badgeClass: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200',
    barToneClass: 'text-indigo-200',
  },
  {
    id: 'teammate',
    role: 'Teammate',
    scope: 'Collaborate',
    previewLine: 'Teammate: Assigned Tasks & Scoped AI unlocked',
    dotClass: 'bg-cyan-400',
    badgeClass: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
    barToneClass: 'text-cyan-200',
  },
]

const SECURITY_TRUST_ITEMS = [
  { icon: LockKeyhole, label: 'Granular RBAC' },
  { icon: RefreshCw, label: 'Real-time Sync' },
  { icon: Sparkles, label: 'AI-Assisted' },
]

const authInputClass =
  'w-full rounded-xl border border-white/10 bg-[#05070E]/80 py-2.5 pl-10 pr-3.5 text-sm text-white outline-none transition-all placeholder:text-slate-500 hover:border-white/20 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20'

const authSubmitButtonClass =
  'group relative inline-flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#05070E] shadow-[0_0_25px_rgba(255,255,255,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-100 hover:shadow-[0_0_32px_rgba(255,255,255,0.28)] active:scale-[0.98] active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400/35 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:active:scale-100 motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100'

function AuthField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2 text-xs font-medium text-slate-300">
      <span>{label}</span>
      {children}
    </label>
  )
}

function AuthErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-5 text-rose-200"
    >
      <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
      <span>{message}</span>
    </div>
  )
}

function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3
  label: string
  barColor: string
  textColor: string
} {
  if (!password) {
    return { score: 0, label: 'Minimum 8 characters', barColor: 'bg-white/10', textColor: 'text-slate-500' }
  }
  let checks = 0
  if (password.length >= 8) checks += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password)) checks += 1
  if (password.length >= 12 || /[^A-Za-z0-9]/.test(password)) checks += 1

  const score = Math.max(1, Math.min(3, checks)) as 1 | 2 | 3
  if (score === 1) {
    return {
      score: 1,
      label: 'Weak',
      barColor: 'bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.5)]',
      textColor: 'text-rose-400',
    }
  }
  if (score === 2) {
    return {
      score: 2,
      label: 'Medium',
      barColor: 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.45)]',
      textColor: 'text-amber-300',
    }
  }
  return {
    score: 3,
    label: 'Strong',
    barColor: 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.5)]',
    textColor: 'text-emerald-300',
  }
}

function IconInput({
  icon: Icon,
  className = '',
  trailing,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  icon: typeof Mail
  trailing?: ReactNode
}) {
  return (
    <div className="relative">
      <Icon
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
      />
      <input className={`${authInputClass} ${trailing ? 'pr-10' : ''} ${className}`} {...props} />
      {trailing}
    </div>
  )
}

function PasswordField({
  label = 'Password',
  value,
  onChange,
  placeholder,
  autoComplete,
  minLength,
  showStrength = false,
}: {
  label?: string
  value: string
  onChange: (nextValue: string) => void
  placeholder?: string
  autoComplete: string
  minLength?: number
  showStrength?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const strength = showStrength ? getPasswordStrength(value) : null

  return (
    <div className="space-y-2">
      <AuthField label={label}>
        <IconInput
          icon={Lock}
          required
          minLength={minLength}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          trailing={
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-label={visible ? 'Hide password' : 'Show password'}
              aria-pressed={visible}
              className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              {visible ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          }
        />
      </AuthField>

      {strength && (
        <div className="space-y-1.5 pt-0.5">
          <div className="grid grid-cols-3 items-center gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((step) => {
              const active = strength.score >= step
              return (
                <span
                  key={step}
                  className={`relative block overflow-hidden rounded-full bg-white/[0.08] transition-[height] duration-300 ease-out motion-reduce:transition-none ${
                    active ? 'h-1.5' : 'h-1'
                  }`}
                >
                  <span
                    className={`block h-full rounded-full transition-[width,background-color] duration-300 ease-out motion-reduce:transition-none ${
                      active ? `w-full ${strength.barColor}` : 'w-0 bg-transparent'
                    }`}
                  />
                </span>
              )
            })}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500">Password strength</span>
            <span className={`font-semibold transition-colors duration-200 ${strength.textColor}`}>{strength.label}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function useAuthErrorShake() {
  const [shaking, setShaking] = useState(false)

  useEffect(() => {
    if (!shaking) return
    const timer = window.setTimeout(() => setShaking(false), 380)
    return () => window.clearTimeout(timer)
  }, [shaking])

  return {
    shaking,
    triggerShake: () => setShaking(true),
  }
}

function AuthShell({
  children,
  title,
  description,
  activeTab,
  shakeCard = false,
}: {
  children: ReactNode
  title: string
  description: string
  activeTab?: 'login' | 'register'
  shakeCard?: boolean
}) {
  const [selectedPreviewRole, setSelectedPreviewRole] = useState<PreviewRoleId>('admin')
  const location = useLocation()
  const locationState = location.state as { fromAuthTab?: 'login' | 'register' } | null
  const isModeSwitch = Boolean(locationState?.fromAuthTab && activeTab && locationState.fromAuthTab !== activeTab)
  const [pillTab, setPillTab] = useState<'login' | 'register'>(
    () => locationState?.fromAuthTab ?? activeTab ?? 'login',
  )

  const activePreview = ROLE_PREVIEW_OPTIONS.find((item) => item.id === selectedPreviewRole) ?? ROLE_PREVIEW_OPTIONS[0]

  useEffect(() => {
    if (!activeTab) return
    const rafId = window.requestAnimationFrame(() => setPillTab(activeTab))
    return () => window.cancelAnimationFrame(rafId)
  }, [activeTab])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-public-auth', '')
    root.classList.remove('dark')
    root.style.colorScheme = 'dark'

    return () => {
      root.removeAttribute('data-public-auth')
      const savedTheme = window.localStorage.getItem('teamflow-theme')
      root.classList.toggle('dark', savedTheme === 'dark')
      root.style.colorScheme = savedTheme === 'dark' ? 'dark' : 'light'
    }
  }, [])

  return (
    <main className="relative isolate flex min-h-screen flex-col justify-between overflow-x-clip bg-[#05070E] text-slate-100 selection:bg-indigo-500/30 selection:text-white">
      {/* Unified Architectural Hairline Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_50%_40%,black_40%,transparent_90%)]"
      />

      {/* Slow-Breathing Ambient Radial Indigo/Cyan Glows */}
      <div
        aria-hidden="true"
        className="teamflow-orb-drift pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_48%_45%_at_76%_48%,rgba(99,102,241,0.22),transparent_70%),radial-gradient(ellipse_40%_38%_at_22%_32%,rgba(34,211,238,0.11),transparent_72%)]"
      />

      {/* Top Navigation Row */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 pt-5 sm:px-8 lg:px-10">
        <Link
          to="/"
          aria-label="TeamFlow home"
          className="group inline-flex items-center gap-2.5 rounded-xl text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/15 bg-gradient-to-b from-white/15 to-white/[0.04] text-indigo-300 shadow-[0_0_0_rgba(99,102,241,0)] transition duration-300 group-hover:border-indigo-400/40 group-hover:shadow-[0_0_24px_rgba(99,102,241,0.45)]">
            <Workflow size={18} strokeWidth={2.2} />
          </span>
          <span className="text-base font-semibold tracking-tight text-white">TeamFlow</span>
        </Link>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-medium text-slate-300 backdrop-blur-md transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <ArrowLeft size={13} />
          Back to home
        </Link>
      </header>

      {/* Main Two-Column Obsidian Showcase */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center px-5 py-6 sm:px-8 lg:px-10">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12 xl:gap-16">
          {/* Left Brand & Interactive Live Role Guardrail Console */}
          <section
            className={`hidden max-w-xl lg:block ${isModeSwitch ? '' : 'teamflow-fade-rise'}`}
            style={isModeSwitch ? undefined : { animationDelay: '50ms' }}
          >
            <span className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-1 text-[10.5px] font-semibold tracking-[0.14em] text-indigo-200 backdrop-blur-md">
              <span
                aria-hidden="true"
                className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
              />
              <Sparkles size={11} className="relative text-indigo-300" />
              <span className="relative">TEAMFLOW AI 2.0 · ZERO-LEAKAGE RBAC</span>
            </span>

            <h2 className="mt-4 bg-gradient-to-b from-white to-slate-400 bg-clip-text text-[2.6rem] font-semibold leading-[1.06] tracking-[-0.04em] text-transparent xl:text-[3.1rem]">
              Bring your team’s best work together.
            </h2>

            <p className="mt-3 max-w-md text-sm leading-6 text-slate-400">
              Enterprise authentication backed by row-level permissions and scoped AI intelligence from the first click.
            </p>

            {/* Interactive Glassmorphic Role-Based Workspace Preview Card */}
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#0B0F1A]/80 p-5 shadow-[0_0_50px_-12px_rgba(99,102,241,0.25)] backdrop-blur-xl">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  </span>
                  <span className="text-xs font-semibold tracking-tight text-white">Role-Based Workspace</span>
                </div>
                <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  LIVE RBAC
                </span>
              </div>

              <div className="mt-3.5 space-y-2" role="group" aria-label="Preview role access on sign in">
                {ROLE_PREVIEW_OPTIONS.map((pill) => {
                  const isSelected = selectedPreviewRole === pill.id
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setSelectedPreviewRole(pill.id)}
                      aria-pressed={isSelected}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left transition-all duration-200 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        isSelected
                          ? 'border-indigo-400/35 bg-white/[0.08] shadow-[0_0_24px_-8px_rgba(99,102,241,0.45)]'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-white">
                        <span className={`h-2 w-2 rounded-full ${pill.dotClass}`} />
                        {pill.role}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${pill.badgeClass}`}>
                        {pill.scope}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Dynamic Live Role-Scoped Preview Bar */}
              <div
                aria-live="polite"
                className="mt-3.5 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#05070E]/90 px-3.5 py-2.5 text-xs transition-all duration-200"
              >
                <Terminal size={13} className="shrink-0 text-indigo-400" />
                <span className={`truncate font-mono text-[11px] font-medium ${activePreview.barToneClass}`}>
                  {activePreview.previewLine}
                </span>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
                {SECURITY_TRUST_ITEMS.map(({ icon: TrustIcon, label }) => (
                  <span key={label} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                    <TrustIcon size={12} className="text-indigo-300" />
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Right Glassmorphic Auth Card */}
          <section className="flex w-full justify-center lg:justify-end">
            <div className="relative w-full max-w-md">
              {/* Ambient Glow Directly Behind Form Card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 -z-10 rounded-[32px] bg-[radial-gradient(circle_at_50%_20%,rgba(99,102,241,0.22),transparent_65%)] blur-2xl"
              />

              <div
                className={`relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0B0F1A]/90 p-6 shadow-[0_20px_70px_-15px_rgba(0,0,0,0.8)] backdrop-blur-2xl sm:p-7 ${
                  shakeCard ? 'teamflow-shake' : isModeSwitch ? '' : 'teamflow-fade-rise'
                }`}
                style={!shakeCard && !isModeSwitch ? { animationDelay: '90ms' } : undefined}
              >
                {/* 1px Indigo-to-Cyan Top Border Highlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/75 to-cyan-400/60"
                />

                {activeTab && (
                  <div
                    role="tablist"
                    aria-label="Authentication view"
                    className="relative mb-5 grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#05070E]/90 p-1"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg border border-white/10 bg-white/[0.08] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      style={{ transform: pillTab === 'register' ? 'translateX(100%)' : 'translateX(0%)' }}
                    />
                    <Link
                      to="/login"
                      state={{ fromAuthTab: activeTab }}
                      role="tab"
                      aria-selected={activeTab === 'login'}
                      className={`relative z-10 rounded-lg py-2 text-center text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        activeTab === 'login' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Sign in
                    </Link>
                    <Link
                      to="/register"
                      state={{ fromAuthTab: activeTab }}
                      role="tab"
                      aria-selected={activeTab === 'register'}
                      className={`relative z-10 rounded-lg py-2 text-center text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        activeTab === 'register' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Create account
                    </Link>
                  </div>
                )}

                <div key={activeTab ?? title} className={isModeSwitch ? 'teamflow-auth-switch' : ''}>
                  <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
                  <p className="mt-1 text-xs leading-5 text-slate-400">{description}</p>

                  {!isSupabaseConfigured && (
                    <div className="mt-4">
                      <AuthErrorBanner message="Connect Supabase to get started. Copy .env.example to .env.local and add your project URL and anon key." />
                    </div>
                  )}

                  <div className="mt-5">{children}</div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Compact Footer Row */}
      <footer className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 pb-4 text-[11px] text-slate-500 sm:px-8 lg:px-10">
        <span>© 2026 TeamFlow Inc.</span>
        <span>Protected by Row-Level Security</span>
      </footer>
    </main>
  )
}

export function LoginPage() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { shaking, triggerShake } = useAuthErrorShake()
  if (user && profile) return <Navigate to="/" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) {
        setError(getSupabaseErrorMessage(authError))
        triggerShake()
      } else {
        navigate('/')
      }
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
      triggerShake()
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      activeTab="login"
      shakeCard={shaking}
      title="Sign in to TeamFlow"
      description="Enter your credentials to access your role-scoped workspace."
    >
      <form onSubmit={submit} onInvalid={triggerShake} className="space-y-4">
        {error && <AuthErrorBanner message={error} />}
        <AuthField label="Work email">
          <IconInput
            icon={Mail}
            required
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </AuthField>

        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="Enter your password"
          autoComplete="current-password"
        />

        <div className="-mt-1 flex justify-end">
          <Link className="text-xs font-medium text-indigo-300 transition hover:text-indigo-200" to="/forgot-password">
            Forgot password?
          </Link>
        </div>

        <button type="submit" className={authSubmitButtonClass} disabled={busy || !isSupabaseConfigured}>
          <span
            aria-hidden="true"
            className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-indigo-200/35 to-transparent"
          />
          {busy ? (
            <>
              <LoaderCircle size={16} className="relative animate-spin" />
              <span className="relative">Signing in…</span>
            </>
          ) : (
            <>
              <span className="relative">Sign in</span>
              <ArrowRight size={16} className="relative transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>

        <p className="pt-1 text-center text-xs text-slate-400">
          New to TeamFlow?{' '}
          <Link
            to="/register"
            state={{ fromAuthTab: 'login' }}
            className="font-semibold text-indigo-300 transition hover:text-indigo-200 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  )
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
  const { shaking, triggerShake } = useAuthErrorShake()
  if (user && profile) return <Navigate to="/" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      })
      if (authError) {
        setError(getSupabaseErrorMessage(authError))
        triggerShake()
      } else if (!data.session) {
        setMessage('Check your email to confirm your account, then sign in.')
      } else {
        navigate('/')
      }
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
      triggerShake()
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      activeTab="register"
      shakeCard={shaking}
      title="Create your account"
      description="Provision your identity and join your team's workspace."
    >
      <form onSubmit={submit} onInvalid={triggerShake} className="space-y-4">
        {error && <AuthErrorBanner message={error} />}
        {message && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-5 text-emerald-200"
          >
            {message}
          </div>
        )}

        <AuthField label="Full name">
          <IconInput
            icon={User}
            required
            maxLength={100}
            autoComplete="name"
            placeholder="Alex Morgan"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </AuthField>

        <AuthField label="Work email">
          <IconInput
            icon={Mail}
            required
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </AuthField>

        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          showStrength
        />

        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-3 text-xs leading-5 text-indigo-200">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-indigo-300" />
          <span>New accounts are created as developers. An administrator can assign a different role.</span>
        </div>

        <button type="submit" className={authSubmitButtonClass} disabled={busy || !isSupabaseConfigured}>
          <span
            aria-hidden="true"
            className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-indigo-200/35 to-transparent"
          />
          {busy ? (
            <>
              <LoaderCircle size={16} className="relative animate-spin" />
              <span className="relative">Creating account…</span>
            </>
          ) : (
            <>
              <span className="relative">Create account</span>
              <ArrowRight size={16} className="relative transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>

        <p className="pt-1 text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link
            to="/login"
            state={{ fromAuthTab: 'register' }}
            className="font-semibold text-indigo-300 transition hover:text-indigo-200 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const { shaking, triggerShake } = useAuthErrorShake()

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (resetError) {
        setError(getSupabaseErrorMessage(resetError))
        triggerShake()
      } else {
        setSent(true)
      }
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
      triggerShake()
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      shakeCard={shaking}
      title="Reset your password"
      description="We'll send a secure password reset link to your email."
    >
      {sent ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-5 text-emerald-200">
          If an account exists for that email, a reset link is on its way.
        </div>
      ) : (
        <form onSubmit={submit} onInvalid={triggerShake} className="space-y-4">
          {error && <AuthErrorBanner message={error} />}
          <AuthField label="Work email">
            <IconInput
              icon={Mail}
              required
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </AuthField>
          <button type="submit" className={authSubmitButtonClass} disabled={busy || !isSupabaseConfigured}>
            {busy ? (
              <>
                <LoaderCircle size={16} className="relative animate-spin" />
                <span className="relative">Sending…</span>
              </>
            ) : (
              <span className="relative">Send reset link</span>
            )}
          </button>
        </form>
      )}
      <Link
        className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-400 transition hover:text-white"
        to="/login"
      >
        <ArrowLeft size={14} /> Back to sign in
      </Link>
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { shaking, triggerShake } = useAuthErrorShake()

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(getSupabaseErrorMessage(updateError))
        triggerShake()
      } else {
        navigate('/login')
      }
    } catch (requestError) {
      setError(getSupabaseErrorMessage(requestError))
      triggerShake()
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      shakeCard={shaking}
      title="Choose a new password"
      description="Use at least 8 characters for your new password."
    >
      <form onSubmit={submit} onInvalid={triggerShake} className="space-y-4">
        {error && <AuthErrorBanner message={error} />}
        <PasswordField
          label="New password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          showStrength
        />
        <button type="submit" className={authSubmitButtonClass} disabled={busy || !isSupabaseConfigured}>
          {busy ? (
            <>
              <LoaderCircle size={16} className="relative animate-spin" />
              <span className="relative">Updating…</span>
            </>
          ) : (
            <span className="relative">Update password</span>
          )}
        </button>
      </form>
      <Link
        className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-400 transition hover:text-white"
        to="/login"
      >
        <ArrowLeft size={14} /> Back to sign in
      </Link>
    </AuthShell>
  )
}
