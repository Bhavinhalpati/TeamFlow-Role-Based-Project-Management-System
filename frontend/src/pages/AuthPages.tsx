import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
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
  ShieldCheck,
  Sparkles,
  User,
  Workflow,
} from 'lucide-react'
import { getSupabaseErrorMessage, supabase, isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../contexts/useAuth'

const authInputClass =
  'w-full rounded-xl border border-slate-200/95 bg-slate-50/70 py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 hover:bg-white focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-600/15 [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#f8fafc] [&:-webkit-autofill]:[-webkit-text-fill-color:#0F172A]'

const authSubmitButtonClass =
  'group relative inline-flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-xl hover:shadow-slate-900/20 active:scale-[0.98] active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0F172A]/20 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:active:scale-100 motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100'

function AuthField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
      <span>{label}</span>
      {children}
    </label>
  )
}

function AuthErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-5 text-rose-700"
    >
      <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-600" />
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
    return { score: 0, label: 'Minimum 8 characters', barColor: 'bg-slate-200', textColor: 'text-slate-400' }
  }
  let checks = 0
  if (password.length >= 8) checks += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password)) checks += 1
  if (password.length >= 12 || /[^A-Za-z0-9]/.test(password)) checks += 1

  const score = Math.max(1, Math.min(3, checks)) as 1 | 2 | 3
  if (score === 1) {
    return { score: 1, label: 'Weak', barColor: 'bg-rose-500', textColor: 'text-rose-600' }
  }
  if (score === 2) {
    return { score: 2, label: 'Medium', barColor: 'bg-amber-500', textColor: 'text-amber-600' }
  }
  return { score: 3, label: 'Strong', barColor: 'bg-emerald-500', textColor: 'text-emerald-600' }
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
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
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
              className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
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
                  className={`relative block overflow-hidden rounded-full bg-slate-200/80 transition-[height] duration-300 ease-out motion-reduce:transition-none ${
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

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    mediaQuery.addEventListener('change', onChange)
    return () => mediaQuery.removeEventListener('change', onChange)
  }, [])

  return reduced
}

/**
 * GPU-accelerated 3D volumetric wave & flowing particle ribbon mesh
 * behind the light-mode login and register screens.
 */
function AuthVolumetricCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const particles: {
      u: number
      v: number
      isRibbon: boolean
      jitter: number
      size: number
      indigo: boolean
    }[] = []

    // Flowing 3D undulating surface grid
    const cols = 48
    const rows = 24
    for (let r = 0; r < rows; r += 1) {
      const v = r / (rows - 1)
      for (let c = 0; c < cols; c += 1) {
        const u = (c / (cols - 1)) * 2 - 1
        particles.push({
          u,
          v,
          isRibbon: false,
          jitter: ((r * 13 + c * 7) % 17) / 17 - 0.5,
          size: (r + c) % 4 === 0 ? 1.7 : 1.15,
          indigo: (r + c) % 3 === 0,
        })
      }
    }

    // Sweeping 3D orbital torus ribbon arch behind the two columns
    const ribbonRings = 34
    const ribbonSegs = 20
    for (let r = 0; r < ribbonRings; r += 1) {
      const v = (r / ribbonRings) * Math.PI * 2
      for (let s = 0; s < ribbonSegs; s += 1) {
        const u = (s / ribbonSegs) * Math.PI * 2
        particles.push({
          u,
          v,
          isRibbon: true,
          jitter: ((r * 7 + s * 11) % 13) / 13 - 0.5,
          size: s % 3 === 0 ? 1.55 : 1.05,
          indigo: (r + s) % 2 === 0,
        })
      }
    }

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const width = parent.clientWidth
      const height = parent.clientHeight
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })

    const onMouseMove = (event: globalThis.MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      mouseRef.current.targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2
      mouseRef.current.targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2
    }
    window.addEventListener('mousemove', onMouseMove, { passive: true })

    let rafId = 0
    const startTime = performance.now()

    const renderFrame = (now: number) => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) {
        if (!reducedMotion) rafId = window.requestAnimationFrame(renderFrame)
        return
      }

      const elapsed = reducedMotion ? 1.0 : (now - startTime) * 0.001
      const m = mouseRef.current
      m.x += (m.targetX - m.x) * 0.05
      m.y += (m.targetY - m.y) * 0.05

      ctx.clearRect(0, 0, width, height)

      const fov = 520
      const centerX = width * 0.5 + m.x * 20
      const centerY = height * 0.52 + m.y * 12

      for (const p of particles) {
        let px = 0
        let py = 0
        let pz = 0
        let alpha = 0

        if (p.isRibbon) {
          const majorR = Math.min(width, 1320) * 0.34
          const minorR = 52
          const spin = p.v + elapsed * 0.24 + m.x * 0.18
          const twist = p.u + spin * 2
          const ringX = (majorR + minorR * Math.cos(twist)) * Math.cos(spin)
          const ringY = minorR * Math.sin(twist) * 1.4 + Math.sin(spin * 2 + elapsed * 0.6) * 48
          const ringZ = (majorR + minorR * Math.cos(twist)) * Math.sin(spin)

          // Tilt the orbital ribbon slightly in 3D space
          const tilt = 0.42 + m.y * 0.08
          px = ringX + p.jitter * 6
          py = ringY * Math.cos(tilt) - ringZ * Math.sin(tilt) - height * 0.04
          pz = ringY * Math.sin(tilt) + ringZ * Math.cos(tilt) + 260

          const depthFactor = Math.max(0.12, Math.min(1, (540 - pz) / 480))
          alpha = Math.min(0.42, depthFactor * 0.42)
        } else {
          // Sweeping 3D wave terrain across the lower/mid canvas
          const spreadX = Math.max(width * 0.72, 620)
          const depth = p.v
          px = p.u * spreadX + m.x * 18 * (1 - depth)
          pz = 80 + depth * 420
          const wave =
            Math.sin(p.u * 4.2 + elapsed * 0.85 + depth * 3.0) * 28 +
            Math.cos(p.u * 2.4 - elapsed * 0.65) * 18
          py = height * 0.14 + depth * 125 + wave + p.jitter * 6
          alpha = Math.max(0.05, (1 - Math.abs(p.u) * 0.65) * (1 - depth * 0.55) * 0.32)
        }

        const perspective = fov / (fov + pz)
        if (perspective <= 0) continue

        const sx = centerX + px * perspective
        const sy = centerY + py * perspective
        if (sx < -12 || sx > width + 12 || sy < -12 || sy > height + 12) continue

        const dotRadius = Math.max(0.65, p.size * perspective * 1.18)
        ctx.beginPath()
        ctx.arc(sx, sy, dotRadius, 0, Math.PI * 2)
        ctx.fillStyle = p.indigo
          ? `rgba(79, 70, 229, ${alpha.toFixed(3)})`
          : `rgba(51, 65, 85, ${(alpha * 0.82).toFixed(3)})`
        ctx.fill()
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    rafId = window.requestAnimationFrame(renderFrame)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouseMove)
    }
  }, [reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
    />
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
  const reducedMotion = usePrefersReducedMotion()
  const location = useLocation()
  const locationState = location.state as { fromAuthTab?: 'login' | 'register' } | null
  const isModeSwitch = Boolean(locationState?.fromAuthTab && activeTab && locationState.fromAuthTab !== activeTab)
  const [pillTab, setPillTab] = useState<'login' | 'register'>(
    () => locationState?.fromAuthTab ?? activeTab ?? 'login',
  )

  useEffect(() => {
    if (!activeTab) return
    const rafId = window.requestAnimationFrame(() => setPillTab(activeTab))
    return () => window.cancelAnimationFrame(rafId)
  }, [activeTab])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-public-auth', '')
    root.classList.remove('dark')
    root.style.colorScheme = 'light'

    return () => {
      root.removeAttribute('data-public-auth')
      try {
        const savedTheme = window.localStorage.getItem('teamflow-theme')
        root.classList.toggle('dark', savedTheme === 'dark')
        root.style.colorScheme = savedTheme === 'dark' ? 'dark' : 'light'
      } catch {
        root.classList.remove('dark')
        root.style.colorScheme = 'light'
      }
    }
  }, [])

  return (
    <main className="relative isolate flex min-h-screen flex-col justify-between overflow-x-clip bg-[#FAFAFC] text-[#0F172A] selection:bg-indigo-500/15 selection:text-indigo-950">
      {/* 3D Animated Volumetric Particle Wave & Orbital Ribbon Canvas */}
      <AuthVolumetricCanvas reducedMotion={reducedMotion} />

      {/* Subtle Light Architectural Hairline Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 bg-[linear-gradient(to_right,rgba(15,23,42,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.03)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_50%_40%,black_40%,transparent_90%)]"
      />

      {/* Slow-Breathing Soft Indigo/Sky Ambient Radial Glows */}
      <div
        aria-hidden="true"
        className="teamflow-orb-drift pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_48%_45%_at_76%_48%,rgba(99,102,241,0.11),transparent_70%),radial-gradient(ellipse_40%_38%_at_22%_32%,rgba(56,189,248,0.09),transparent_72%)]"
      />

      {/* Top Navigation Row */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5 sm:px-8">
        <Link
          to="/"
          aria-label="TeamFlow home"
          className="group inline-flex items-center gap-2.5 rounded-full text-[#0F172A] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#0F172A] text-white shadow-sm transition duration-300 group-hover:bg-slate-800 group-hover:shadow-md">
            <Workflow size={18} strokeWidth={2.2} />
          </span>
          <span className="text-base font-semibold tracking-tight text-[#0F172A]">TeamFlow</span>
        </Link>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-4 py-1.5 text-xs font-medium text-slate-600 shadow-2xs backdrop-blur-md transition hover:border-slate-300 hover:bg-white hover:text-[#0F172A] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
        >
          <ArrowLeft size={13} />
          Back to home
        </Link>
      </header>

      {/* Main Two-Column Light SaaS Showcase */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-6 sm:px-8">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12 xl:gap-16">
          {/* Left Editorial Brand Column */}
          <section
            className={`hidden max-w-lg lg:flex lg:flex-col lg:justify-center ${isModeSwitch ? '' : 'teamflow-fade-rise'}`}
            style={isModeSwitch ? undefined : { animationDelay: '50ms' }}
          >
            <div>
              <span className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-indigo-200/90 bg-indigo-50/90 px-3.5 py-1 text-[10.5px] font-semibold tracking-[0.14em] text-indigo-700 shadow-2xs">
                <span
                  aria-hidden="true"
                  className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                />
                <Sparkles size={11} className="relative text-indigo-600" />
                <span className="relative">TEAMFLOW AI 2.0 · ZERO-LEAKAGE RBAC</span>
              </span>
            </div>

            <h2 className="mt-5 text-4xl font-semibold leading-[1.12] tracking-tight text-[#0F172A] lg:text-5xl">
              Bring your team&rsquo;s best work together.
            </h2>

            <p className="mt-5 text-base leading-relaxed text-slate-500 lg:text-[17px]">
              Enterprise authentication backed by row-level permissions and scoped AI intelligence from the first click.
            </p>

            {/* Delicate Hairline Divider + Trust Caption */}
            <div
              aria-hidden="true"
              className="mt-7 h-px w-28 bg-gradient-to-r from-indigo-500/45 via-slate-300/70 to-transparent"
            />
            <p className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-500">
              <LockKeyhole size={13} className="shrink-0 text-indigo-600" />
              <span>Row-level security enforced across every workspace session.</span>
            </p>
          </section>

          {/* Right Elevated White Glassmorphic Auth Card */}
          <section className="flex w-full justify-center lg:justify-end">
            <div className="relative w-full max-w-md">
              {/* Soft Ambient Glow Directly Behind Card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 -z-10 rounded-[32px] bg-[radial-gradient(circle_at_50%_20%,rgba(99,102,241,0.14),transparent_65%)] blur-2xl"
              />

              <div
                className={`relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-[0_24px_70px_-20px_rgba(15,23,42,0.14)] backdrop-blur-xl sm:p-7 ${
                  shakeCard ? 'teamflow-shake' : isModeSwitch ? '' : 'teamflow-fade-rise'
                }`}
                style={!shakeCard && !isModeSwitch ? { animationDelay: '90ms' } : undefined}
              >
                {/* 1px Subtle Indigo-to-Sky Top Highlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500/45 to-sky-400/35"
                />

                {activeTab && (
                  <div
                    role="tablist"
                    aria-label="Authentication view"
                    className="relative mb-5 grid grid-cols-2 rounded-full border border-slate-200/90 bg-slate-100/85 p-1"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-xs ring-1 ring-slate-200/70 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      style={{ transform: pillTab === 'register' ? 'translateX(100%)' : 'translateX(0%)' }}
                    />
                    <Link
                      to="/login"
                      state={{ fromAuthTab: activeTab }}
                      role="tab"
                      aria-selected={activeTab === 'login'}
                      className={`relative z-10 rounded-full py-2 text-center text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${
                        activeTab === 'login' ? 'text-[#0F172A]' : 'text-slate-500 hover:text-[#0F172A]'
                      }`}
                    >
                      Sign in
                    </Link>
                    <Link
                      to="/register"
                      state={{ fromAuthTab: activeTab }}
                      role="tab"
                      aria-selected={activeTab === 'register'}
                      className={`relative z-10 rounded-full py-2 text-center text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${
                        activeTab === 'register' ? 'text-[#0F172A]' : 'text-slate-500 hover:text-[#0F172A]'
                      }`}
                    >
                      Create account
                    </Link>
                  </div>
                )}

                <div key={activeTab ?? title} className={isModeSwitch ? 'teamflow-auth-switch' : ''}>
                  <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">{title}</h1>
                  <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>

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
      <footer className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 pb-4 text-[11px] text-slate-400 sm:px-8">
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
          <Link className="text-xs font-semibold text-indigo-600 transition hover:text-indigo-500" to="/forgot-password">
            Forgot password?
          </Link>
        </div>

        <button type="submit" className={authSubmitButtonClass} disabled={busy || !isSupabaseConfigured}>
          <span
            aria-hidden="true"
            className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent"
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

        <p className="pt-1 text-center text-xs text-slate-500">
          New to TeamFlow?{' '}
          <Link
            to="/register"
            state={{ fromAuthTab: 'login' }}
            className="font-semibold text-indigo-600 transition hover:text-indigo-500 hover:underline"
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
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-5 text-emerald-700"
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

        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/80 p-3 text-xs leading-5 text-indigo-950">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-indigo-600" />
          <span>New accounts are created as developers. An administrator can assign a different role.</span>
        </div>

        <button type="submit" className={authSubmitButtonClass} disabled={busy || !isSupabaseConfigured}>
          <span
            aria-hidden="true"
            className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent"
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

        <p className="pt-1 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link
            to="/login"
            state={{ fromAuthTab: 'register' }}
            className="font-semibold text-indigo-600 transition hover:text-indigo-500 hover:underline"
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
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-5 text-emerald-700">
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
        className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-[#0F172A]"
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
        className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-[#0F172A]"
        to="/login"
      >
        <ArrowLeft size={14} /> Back to sign in
      </Link>
    </AuthShell>
  )
}
