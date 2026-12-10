import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  Check,
  CheckCircle2,
  CheckSquare,
  Command,
  Database,
  EyeOff,
  FolderKanban,
  KeyRound,
  LockKeyhole,
  Menu,
  MessageCircle,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Workflow,
  X,
  Zap,
} from 'lucide-react'
import { Link } from 'react-router-dom'

type HeroRoleId = 'admin' | 'manager' | 'developer'
type CommandPromptId = 'audit' | 'rebalance' | 'brief'
type MatrixCol = 'view' | 'edit' | 'admin'
type SprintStatus = 'In Progress' | 'In Review' | 'Completed'

interface HeroRoleConfig {
  id: HeroRoleId
  label: string
  userName: string
  userInitials: string
  accessLabel: string
  accessBadgeClass: string
  toggles: { label: string; enabled: boolean }[]
  aiScopeBadge: string
  aiScopeBadgeClass: string
  aiMasked: boolean
  aiSummary: string
  aiMetrics: { label: string; value: string }[]
}

const HERO_ROLES: HeroRoleConfig[] = [
  {
    id: 'admin',
    label: 'Admin',
    userName: 'Alex Morgan',
    userInitials: 'AM',
    accessLabel: 'Full Workspace Control',
    accessBadgeClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
    toggles: [
      { label: 'Manage Billing & Roles', enabled: true },
      { label: 'Delete Projects', enabled: true },
      { label: 'Assign Tasks', enabled: true },
      { label: 'AI Workspace Assistant', enabled: true },
    ],
    aiScopeBadge: 'Unrestricted Tenant Scope',
    aiScopeBadgeClass: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
    aiMasked: false,
    aiSummary: 'Q4 budget burn at 68% · 2 RBAC policy updates verified · All 4 production clusters healthy.',
    aiMetrics: [
      { label: 'Org Burn', value: '68%' },
      { label: 'Audit Alerts', value: '0' },
      { label: 'Active Seats', value: '42' },
    ],
  },
  {
    id: 'manager',
    label: 'Project Manager',
    userName: 'Maya Kim',
    userInitials: 'MK',
    accessLabel: 'Sprint & Task Access',
    accessBadgeClass: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200',
    toggles: [
      { label: 'Manage Billing & Roles', enabled: false },
      { label: 'Delete Projects', enabled: false },
      { label: 'Assign Tasks', enabled: true },
      { label: 'AI Workspace Assistant', enabled: true },
    ],
    aiScopeBadge: 'Project-Scoped Context',
    aiScopeBadgeClass: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-200',
    aiMasked: true,
    aiSummary: 'Sprint velocity at 86% · 1 API dependency flagged · Billing & tenant audit logs excluded.',
    aiMetrics: [
      { label: 'Velocity', value: '86%' },
      { label: 'Open Risks', value: '1' },
      { label: 'Team Load', value: '74%' },
    ],
  },
  {
    id: 'developer',
    label: 'Developer',
    userName: 'Jordan Diaz',
    userInitials: 'JD',
    accessLabel: 'Code & Task Execution',
    accessBadgeClass: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
    toggles: [
      { label: 'Manage Billing & Roles', enabled: false },
      { label: 'Delete Projects', enabled: false },
      { label: 'Assign Tasks', enabled: false },
      { label: 'AI Workspace Assistant', enabled: true },
    ],
    aiScopeBadge: 'Restricted data masked by RBAC',
    aiScopeBadgeClass: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
    aiMasked: true,
    aiSummary: '2 assigned tasks due tomorrow (TF-108, TF-114). Financial, billing & org audit metrics hidden.',
    aiMetrics: [
      { label: 'My Tasks', value: '2' },
      { label: 'Claimable', value: '1' },
      { label: 'Org Metrics', value: 'Masked' },
    ],
  },
]

const HERO_TRUST_METRICS = [
  { value: '<15ms', label: 'Auth Latency' },
  { value: 'Row-Level', label: 'AI Guardrails' },
  { value: '99.99%', label: 'Uptime SLA' },
]

interface CommandScenario {
  id: CommandPromptId
  chip: string
  commandText: string
  guardBadge: string
  scopeBadge: string
  steps: { label: string; meta: string }[]
  outputTitle: string
  outputLines: string[]
}

const COMMAND_SCENARIOS: CommandScenario[] = [
  {
    id: 'audit',
    chip: 'Audit role permissions',
    commandText: 'Audit role permissions across all active production projects',
    guardBadge: 'Policy Guard: Passed',
    scopeBadge: 'Admin RLS Verified',
    steps: [
      { label: 'Scanned 4 built-in & custom roles against Postgres RLS rules', meta: '11ms' },
      { label: 'Verified zero privilege escalation paths on /billing and /roles', meta: '14ms' },
      { label: 'Flagged 1 stale invite token pending admin review', meta: 'Done' },
    ],
    outputTitle: 'RBAC Audit Summary',
    outputLines: [
      '42 active members adhere to least-privilege task & project scopes.',
      'Developer role remains strictly isolated from project deletion and billing.',
    ],
  },
  {
    id: 'rebalance',
    chip: 'Rebalance overloaded sprint',
    commandText: 'Rebalance overloaded sprint tasks for Q4 Platform Launch',
    guardBadge: 'Policy Guard: Passed',
    scopeBadge: 'PM Scope Verified',
    steps: [
      { label: 'Detected Jordan Diaz at 94% capacity (6 active tasks)', meta: '9ms' },
      { label: 'Identified 2 unassigned Frontend tasks eligible for role claim queue', meta: '16ms' },
      { label: 'Simulated load redistribution: brings sprint peak down to 74%', meta: 'Ready' },
    ],
    outputTitle: 'Workload Rebalance Proposal',
    outputLines: [
      'Move TF-119 (API Docs) & TF-122 (Token QA) to Frontend role queue.',
      'Balances team utilization across 3 engineers with zero missed deadlines.',
    ],
  },
  {
    id: 'brief',
    chip: 'Generate weekly executive brief',
    commandText: 'Generate weekly executive brief from authorized workspace data',
    guardBadge: 'Policy Guard: Passed',
    scopeBadge: 'Zero-Leakage Filter',
    steps: [
      { label: 'Aggregated 18 completed tasks across 4 authorized projects', meta: '13ms' },
      { label: 'Cross-checked milestone deadlines and blocker threads in #product-launch', meta: '18ms' },
      { label: 'Redacted restricted member metadata before synthesis', meta: 'Verified' },
    ],
    outputTitle: 'Executive Weekly Brief',
    outputLines: [
      'Q4 Platform Launch is 78% complete (+14% WoW) with zero critical blockers.',
      'Auth & RBAC hardening finished ahead of schedule; QA sign-off begins Thursday.',
    ],
  },
]

interface BentoMatrixRow {
  id: string
  module: string
  view: boolean
  edit: boolean
  admin: boolean
}

const INITIAL_BENTO_MATRIX: BentoMatrixRow[] = [
  { id: 'projects', module: 'Projects', view: true, edit: true, admin: false },
  { id: 'tasks', module: 'Sprint Tasks', view: true, edit: true, admin: false },
  { id: 'billing', module: 'Billing & Roles', view: false, edit: false, admin: false },
]

interface BentoSprintTask {
  id: string
  code: string
  title: string
  status: SprintStatus
}

const INITIAL_SPRINT_TASKS: BentoSprintTask[] = [
  { id: 's1', code: 'TF-104', title: 'RBAC policy engine', status: 'Completed' },
  { id: 's2', code: 'TF-108', title: 'WebSocket presence', status: 'In Review' },
  { id: 's3', code: 'TF-112', title: 'AI brief synthesizer', status: 'In Progress' },
]

const AUDIT_FEED_POOL = [
  { text: 'Admin granted Deploy access to Aniket', time: 'Just now', tone: 'bg-emerald-400' },
  { text: 'RLS Policy enforced on /billing', time: '2m ago', tone: 'bg-indigo-400' },
  { text: 'AI context filtered for Developer role', time: '5m ago', tone: 'bg-cyan-400' },
  { text: 'Custom role QA Reviewer verified', time: '9m ago', tone: 'bg-violet-400' },
  { text: 'Signed URL issued for sprint-spec.pdf', time: '14m ago', tone: 'bg-emerald-400' },
  { text: 'Project Manager updated TF-108 assignee', time: '18m ago', tone: 'bg-indigo-400' },
]

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    icon: FolderKanban,
    title: 'Create Workspace',
    description: 'Spin up your tenant workspace, structure active projects, and invite members with default least-privilege roles.',
  },
  {
    step: '02',
    icon: LockKeyhole,
    title: 'Define Roles & Matrix',
    description: 'Configure built-in roles or build custom permission matrices enforced natively by Postgres Row-Level Security.',
  },
  {
    step: '03',
    icon: Sparkles,
    title: 'Collaborate with AI',
    description: 'Run ⌘K briefs, ship tasks on live Kanban boards, and message in role-scoped channels with zero data leakage.',
  },
]

const ARCHITECTURE_PILLARS = [
  {
    icon: Database,
    title: 'Row-Level Security (RLS)',
    detail: 'Every SQL query and subscription is evaluated against tenant & role policies.',
    accent: 'text-indigo-300 bg-indigo-500/10 border-indigo-400/20',
  },
  {
    icon: BrainCircuit,
    title: 'Zero-Leakage AI Context',
    detail: 'Prompts only hydrate tasks and projects your active role is permitted to read.',
    accent: 'text-violet-300 bg-violet-500/10 border-violet-400/20',
  },
  {
    icon: KeyRound,
    title: 'End-to-End Encryption',
    detail: 'TLS 1.3 transport, signed short-lived storage URLs, and encrypted secrets.',
    accent: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/20',
  },
  {
    icon: Zap,
    title: 'Real-Time WebSockets',
    detail: 'Sub-second task state, presence indicators, and channel messaging sync.',
    accent: 'text-emerald-300 bg-emerald-500/10 border-emerald-400/20',
  },
]

const FOOTER_COLUMNS = [
  {
    heading: 'Product',
    links: [
      { label: 'Command Center', href: '#command-center', isRoute: false },
      { label: 'Bento Platform', href: '#features', isRoute: false },
      { label: 'How it Works', href: '#how-it-works', isRoute: false },
      { label: 'Start Free', href: '/register', isRoute: true },
    ],
  },
  {
    heading: 'Security & RBAC',
    links: [
      { label: 'Row-Level Security', href: '#security', isRoute: false },
      { label: 'Zero-Leakage AI', href: '#security', isRoute: false },
      { label: 'Live Audit Stream', href: '#features', isRoute: false },
      { label: 'Role Simulator', href: '#hero-simulator', isRoute: false },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { label: 'AI Workflows', href: '#command-center', isRoute: false },
      { label: 'Workload Balancer', href: '#features', isRoute: false },
      { label: 'Sprint Velocity', href: '#features', isRoute: false },
      { label: 'Sign in', href: '/login', isRoute: true },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy Policy', href: '#security', isRoute: false },
      { label: 'Terms of Service', href: '#security', isRoute: false },
      { label: 'SOC2 Architecture', href: '#security', isRoute: false },
      { label: 'DPA & Compliance', href: '#security', isRoute: false },
    ],
  },
]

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

function useScrollReveal<T extends HTMLElement>(threshold = 0.15) {
  const ref = useRef<T>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || reducedMotion || !('IntersectionObserver' in window)) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting)
      },
      { threshold, rootMargin: '0px 0px -32px 0px' },
    )

    observer.observe(element)
    return () => observer.disconnect()
  }, [reducedMotion, threshold])

  return { ref, isShown: reducedMotion || isVisible }
}

function ScrollReveal({
  children,
  className = '',
  delayMs = 0,
  threshold = 0.15,
}: {
  children: ReactNode
  className?: string
  delayMs?: number
  threshold?: number
}) {
  const { ref, isShown } = useScrollReveal<HTMLDivElement>(threshold)

  return (
    <div
      ref={ref}
      style={{ transitionDelay: isShown ? `${delayMs}ms` : '0ms' }}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none ${
        isShown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-8 scale-[0.98] opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}

function SpotlightCard({
  children,
  className = '',
  delayMs = 0,
}: {
  children: ReactNode
  className?: string
  delayMs?: number
}) {
  const cardRef = useRef<HTMLElement>(null)
  const { ref: revealRef, isShown } = useScrollReveal<HTMLDivElement>(0.15)

  const handleMouseMove = (event: MouseEvent<HTMLElement>) => {
    const card = cardRef.current
    if (!card) return
    const rect = card.getBoundingClientRect()
    card.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
    card.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
  }

  return (
    <div
      ref={revealRef}
      style={{ transitionDelay: isShown ? `${delayMs}ms` : '0ms' }}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none ${
        isShown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-8 scale-[0.98] opacity-0'
      } ${className}`}
    >
      <article
        ref={cardRef}
        onMouseMove={handleMouseMove}
        className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B0F1A]/90 p-6 transition-colors duration-300 hover:border-indigo-500/40"
      >
        {/* Mouse-tracking border & inner spotlight glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              'radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(99, 102, 241, 0.14), transparent 60%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            padding: '1px',
            background:
              'radial-gradient(300px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(129, 140, 248, 0.55), transparent 60%)',
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />

        <div className="relative z-10 flex h-full flex-col justify-between">{children}</div>
      </article>
    </div>
  )
}

function HeroRoleConsole() {
  const [selectedRole, setSelectedRole] = useState<HeroRoleId>('admin')
  const active = HERO_ROLES.find((role) => role.id === selectedRole) ?? HERO_ROLES[0]

  return (
    <div id="hero-simulator" className="teamflow-hero-console-enter relative mx-auto w-full max-w-[600px] lg:max-w-none">
      <div
        className="transition-transform duration-150 ease-out will-change-transform motion-reduce:!transform-none"
        style={{ transform: 'translate3d(0, var(--console-y, 0px), 0)' }}
      >
        {/* Ambient Glow */}
        <div
          aria-hidden="true"
          className="teamflow-orb-drift pointer-events-none absolute -inset-6 -z-10 rounded-[36px] bg-[radial-gradient(ellipse_at_75%_20%,rgba(99,102,241,0.34),transparent_58%),radial-gradient(ellipse_at_20%_85%,rgba(34,211,238,0.18),transparent_55%)] blur-2xl"
        />

        {/* Floating Dual-Layer Glassmorphic Console */}
        <div className="teamflow-float rounded-2xl border border-white/15 bg-[#0B0F1A]/90 p-2 shadow-[0_0_50px_-12px_rgba(99,102,241,0.35)] ring-1 ring-inset ring-white/10 backdrop-blur-xl">
          <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <span className="text-xs font-semibold tracking-tight text-white">RBAC &amp; AI Guardrail Console</span>
              </div>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-400">
                RLS · Active
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Simulate role access and AI context"
              className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-[#05070E] p-1"
            >
              {HERO_ROLES.map((role) => {
                const isActive = role.id === selectedRole
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedRole(role.id)}
                    className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      isActive
                        ? 'bg-gradient-to-b from-white to-slate-200 text-[#05070E] shadow-sm'
                        : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    {role.label}
                  </button>
                )
              })}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 transition-all duration-300">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-indigo-400/30 bg-indigo-500/20 text-[11px] font-bold text-indigo-100">
                  {active.userInitials}
                </span>
                <div>
                  <p className="text-xs font-semibold text-white">{active.userName}</p>
                  <p className="text-[10.5px] text-slate-400">Role: {active.label}</p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors duration-300 ${active.accessBadgeClass}`}
              >
                <LockKeyhole size={10} />
                {active.accessLabel}
              </span>
            </div>

            <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
              {active.toggles.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0B0F1A] px-3 py-2"
                >
                  <span
                    className={`truncate text-[11px] font-medium transition-colors duration-300 ${
                      item.enabled ? 'text-slate-100' : 'text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border transition-colors duration-300 ${
                      item.enabled ? 'border-indigo-400/50 bg-indigo-500' : 'border-white/10 bg-slate-800'
                    }`}
                  >
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                        item.enabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3.5 rounded-xl border border-indigo-500/25 bg-[linear-gradient(135deg,rgba(99,102,241,0.12)_0%,rgba(11,15,26,0.95)_70%)] p-3.5 transition-all duration-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-indigo-200">
                  <Sparkles size={12} className="text-indigo-300" />
                  Role-Scoped AI Output
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors duration-300 ${active.aiScopeBadgeClass}`}
                >
                  {active.aiMasked ? <EyeOff size={10} /> : <ShieldCheck size={10} />}
                  {active.aiScopeBadge}
                </span>
              </div>

              <p className="mt-2.5 text-xs leading-5 text-slate-200">{active.aiSummary}</p>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-2.5">
                {active.aiMetrics.map((metric) => (
                  <div key={metric.label} className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                    <p className="text-[9.5px] font-medium text-slate-400">{metric.label}</p>
                    <p
                      className={`mt-0.5 font-mono text-xs font-bold ${
                        metric.value === 'Masked' ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function AiCommandCenterSection({ reducedMotion }: { reducedMotion: boolean }) {
  const [activeCommandId, setActiveCommandId] = useState<CommandPromptId>('audit')
  const [userInteracted, setUserInteracted] = useState(false)
  const [typedCount, setTypedCount] = useState(() => COMMAND_SCENARIOS[0].commandText.length)
  const [phase, setPhase] = useState<'ready' | 'thinking'>('ready')

  const activeScenario = COMMAND_SCENARIOS.find((item) => item.id === activeCommandId) ?? COMMAND_SCENARIOS[0]

  // Live typewriter + thinking shimmer wave when scenario switches
  useEffect(() => {
    if (reducedMotion) return

    const fullLength = activeScenario.commandText.length
    let current = 0
    const startTimer = window.setTimeout(() => {
      setPhase('thinking')
      setTypedCount(0)
    }, 0)

    const typeTimer = window.setInterval(() => {
      current += 2
      if (current >= fullLength) {
        setTypedCount(fullLength)
        window.clearInterval(typeTimer)
      } else {
        setTypedCount(current)
      }
    }, 18)

    const readyTimer = window.setTimeout(() => {
      setPhase('ready')
    }, 520)

    return () => {
      window.clearTimeout(startTimer)
      window.clearInterval(typeTimer)
      window.clearTimeout(readyTimer)
    }
  }, [activeScenario.commandText, reducedMotion])

  // Subtle idle auto-demo cycle until user clicks a prompt chip
  useEffect(() => {
    if (reducedMotion || userInteracted) return
    const cycleTimer = window.setInterval(() => {
      setActiveCommandId((prev) => {
        const idx = COMMAND_SCENARIOS.findIndex((item) => item.id === prev)
        return COMMAND_SCENARIOS[(idx + 1) % COMMAND_SCENARIOS.length].id
      })
    }, 6500)
    return () => window.clearInterval(cycleTimer)
  }, [reducedMotion, userInteracted])

  const displayedText = reducedMotion
    ? activeScenario.commandText
    : activeScenario.commandText.slice(0, Math.min(typedCount, activeScenario.commandText.length))

  return (
    <section id="command-center" className="relative scroll-mt-20 border-b border-white/[0.08] px-5 py-20 sm:px-8 lg:px-10">
      <div
        aria-hidden="true"
        className="teamflow-orb-drift pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_55%_45%_at_50%_30%,rgba(99,102,241,0.15),transparent_70%)]"
      />

      <div className="mx-auto max-w-5xl">
        <ScrollReveal className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] font-semibold text-indigo-300">
            <Command size={12} /> AI Command Center
          </span>
          <h2 className="mt-4 bg-gradient-to-b from-white to-slate-300 bg-clip-text text-3xl font-semibold tracking-[-0.04em] text-transparent sm:text-4xl">
            Command your workspace at the speed of thought.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">
            Watch autonomous workflows verify permissions in real time—or click any prompt below to run your own simulation.
          </p>
        </ScrollReveal>

        <ScrollReveal delayMs={100} className="mt-10">
          <div className="rounded-2xl border border-white/15 bg-[#0B0F1A]/95 p-4 shadow-[0_0_60px_-18px_rgba(99,102,241,0.4)] backdrop-blur-xl sm:p-6">
            {/* Live Typewriter Command Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#05070E] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Sparkles size={16} className="shrink-0 text-indigo-400" />
                <span className="truncate font-mono text-xs text-slate-200 sm:text-sm">
                  {displayedText}
                  <span
                    aria-hidden="true"
                    className="teamflow-cursor-blink ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 bg-indigo-400 align-baseline"
                  />
                </span>
              </div>
              <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-400">
                ⌘K
              </span>
            </div>

            {/* 3 Clickable Prompt Chips */}
            <div role="tablist" aria-label="AI Command Center sample prompts" className="mt-3.5 flex flex-wrap gap-2">
              {COMMAND_SCENARIOS.map((scenario) => {
                const isSelected = scenario.id === activeCommandId
                return (
                  <button
                    key={scenario.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setUserInteracted(true)
                      setActiveCommandId(scenario.id)
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'border-indigo-400/50 bg-indigo-500/20 text-white shadow-[0_0_20px_-6px_rgba(99,102,241,0.6)]'
                        : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <Terminal size={12} className={isSelected ? 'text-indigo-300' : 'text-slate-500'} />
                    {scenario.chip}
                  </button>
                )
              })}
            </div>

            {/* Structured AI Execution Card / Thinking Shimmer Wave */}
            <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#070B14] p-4 sm:p-5">
              {!reducedMotion && phase === 'thinking' ? (
                <div className="space-y-3 py-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                    <Sparkles size={14} className="motion-safe:animate-spin" />
                    Verifying RLS permissions &amp; synthesizing workspace graph…
                  </div>
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-3 w-3/4 rounded-full bg-indigo-500/20" />
                    <div className="h-3 w-1/2 rounded-full bg-violet-500/15" />
                    <div className="h-3 w-2/3 rounded-full bg-cyan-500/15" />
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-500/20 text-indigo-300">
                        <BrainCircuit size={15} />
                      </span>
                      <span className="text-xs font-bold text-white">{activeScenario.outputTitle}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 size={10} />
                        {activeScenario.guardBadge}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-200">
                        <LockKeyhole size={10} />
                        {activeScenario.scopeBadge}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    {activeScenario.steps.map((step) => (
                      <div
                        key={step.label}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2.5 text-slate-300">
                          <Check size={13} className="shrink-0 text-emerald-400" />
                          {step.label}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-indigo-300">{step.meta}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.07] p-3.5">
                    <ul className="space-y-1.5 text-xs leading-5 text-slate-200">
                      {activeScenario.outputLines.map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  )
}

export function HomePage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [currentYear] = useState(() => new Date().getFullYear())
  const [isScrolled, setIsScrolled] = useState(false)
  const [bentoMatrix, setBentoMatrix] = useState<BentoMatrixRow[]>(INITIAL_BENTO_MATRIX)
  const [sprintTasks, setSprintTasks] = useState<BentoSprintTask[]>(INITIAL_SPRINT_TASKS)
  const [rebalanceApplied, setRebalanceApplied] = useState(false)
  const [auditCursor, setAuditCursor] = useState(0)

  const reducedMotion = usePrefersReducedMotion()
  const progressBarRef = useRef<HTMLDivElement>(null)
  const heroSectionRef = useRef<HTMLElement>(null)
  const { ref: workloadRef, isShown: workloadInView } = useScrollReveal<HTMLDivElement>(0.2)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-public-home', '')
    root.classList.remove('dark')
    root.style.colorScheme = 'dark'

    return () => {
      root.removeAttribute('data-public-home')
      const savedTheme = window.localStorage.getItem('teamflow-theme')
      root.classList.toggle('dark', savedTheme === 'dark')
      root.style.colorScheme = savedTheme === 'dark' ? 'dark' : 'light'
    }
  }, [])

  // Top 2px laser scroll progress, dynamic navbar state, and hero parallax
  useEffect(() => {
    let rafId = 0

    const updateOnScroll = () => {
      rafId = 0
      const scrollY = window.scrollY
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const ratio = Math.min(1, Math.max(0, scrollY / maxScroll))

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio})`
      }

      setIsScrolled((prev) => {
        const next = scrollY > 30
        return prev === next ? prev : next
      })

      if (heroSectionRef.current && !reducedMotion) {
        const clampedY = Math.min(480, scrollY)
        heroSectionRef.current.style.setProperty('--orb-y', `${(clampedY * 0.14).toFixed(1)}px`)
        heroSectionRef.current.style.setProperty('--console-y', `${(clampedY * -0.06).toFixed(1)}px`)
      }
    }

    const handleScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateOnScroll)
    }

    updateOnScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
    }
  }, [reducedMotion])

  // Continuous live security audit ticker rotation
  useEffect(() => {
    if (reducedMotion) return
    const timer = window.setInterval(() => {
      setAuditCursor((prev) => (prev + 1) % AUDIT_FEED_POOL.length)
    }, 3600)
    return () => window.clearInterval(timer)
  }, [reducedMotion])

  const liveAuditItems = Array.from({ length: 4 }, (_, offset) => {
    const idx = (auditCursor + offset) % AUDIT_FEED_POOL.length
    return { ...AUDIT_FEED_POOL[idx], seqKey: `${auditCursor}-${idx}` }
  })

  const toggleMatrixCell = (rowId: string, col: MatrixCol) => {
    setBentoMatrix((current) =>
      current.map((row) => (row.id === rowId ? { ...row, [col]: !row[col] } : row)),
    )
  }

  const cycleSprintStatus = (taskId: string) => {
    const order: SprintStatus[] = ['In Progress', 'In Review', 'Completed']
    setSprintTasks((current) =>
      current.map((task) => {
        if (task.id !== taskId) return task
        const next = order[(order.indexOf(task.status) + 1) % order.length]
        return { ...task, status: next }
      }),
    )
  }

  const sprintCompleted = sprintTasks.filter((task) => task.status === 'Completed').length
  const sprintPercent = Math.round((sprintCompleted / sprintTasks.length) * 100)

  return (
    <main className="min-h-screen overflow-x-clip bg-[#05070E] text-slate-100 selection:bg-indigo-500/30 selection:text-white">
      {/* Top 2px Glowing Scroll-Progress Laser Line */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] bg-white/[0.04]">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-indigo-500 via-violet-400 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.85)] will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Dynamic Translucent Glass Header */}
      <header
        className={`sticky top-0 z-50 border-b transition-all duration-300 ${
          isScrolled
            ? 'border-white/15 bg-[#05070E]/85 shadow-lg shadow-black/40 backdrop-blur-xl'
            : 'border-white/[0.08] bg-[#05070E]/65 backdrop-blur-md'
        }`}
      >
        <nav
          aria-label="Main navigation"
          className={`mx-auto flex max-w-7xl items-center justify-between px-5 transition-[height] duration-300 sm:px-8 lg:px-10 ${
            isScrolled ? 'h-14' : 'h-16'
          }`}
        >
          <div className="flex items-center gap-6">
            <Link
              to="/"
              aria-label="TeamFlow home"
              className="inline-flex items-center gap-2.5 rounded-lg text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-gradient-to-b from-white/15 to-white/5 text-indigo-300">
                <Workflow size={17} strokeWidth={2.2} />
              </span>
              <span className="text-base font-semibold tracking-tight">TeamFlow</span>
            </Link>

            <a
              href="#command-center"
              className="hidden items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-indigo-200 shadow-[0_0_16px_-4px_rgba(99,102,241,0.55)] transition hover:border-indigo-400/50 hover:bg-indigo-500/20 lg:inline-flex"
            >
              <Command size={11} />K Command
            </a>
          </div>

          <div className="hidden items-center gap-7 md:flex">
            <a href="#command-center" className="text-xs font-medium text-slate-400 transition hover:text-white">
              Command
            </a>
            <a href="#features" className="text-xs font-medium text-slate-400 transition hover:text-white">
              Platform
            </a>
            <a href="#how-it-works" className="text-xs font-medium text-slate-400 transition hover:text-white">
              Workflow
            </a>
            <a href="#security" className="text-xs font-medium text-slate-400 transition hover:text-white">
              Security
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="hidden rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-bold text-[#05070E] shadow-[0_0_24px_-6px_rgba(255,255,255,0.6)] transition hover:bg-slate-100"
            >
              Start Free
              <ArrowRight size={13} />
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="grid h-9 w-9 place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white md:hidden"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="border-t border-white/[0.08] bg-[#05070E] px-5 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {[
                ['Command Center', '#command-center'],
                ['Platform Bento', '#features'],
                ['How it Works', '#how-it-works'],
                ['Security', '#security'],
              ].map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  {label}
                </a>
              ))}
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white"
              >
                Sign in
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* AI-Era Hero Section + Scroll Parallax + Interactive Role Console */}
      <section ref={heroSectionRef} className="relative isolate overflow-hidden border-b border-white/[0.08]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-20 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:44px_44px]"
        />
        <div
          aria-hidden="true"
          className="teamflow-orb-drift pointer-events-none absolute inset-0 -z-10 will-change-transform"
          style={{
            transform: 'translate3d(0, var(--orb-y, 0px), 0)',
            backgroundImage:
              'radial-gradient(ellipse 70% 55% at 50% -5%, rgba(99, 102, 241, 0.28), transparent 70%), radial-gradient(circle at 82% 40%, rgba(139, 92, 246, 0.16), transparent 55%), radial-gradient(circle at 15% 75%, rgba(34, 211, 238, 0.12), transparent 50%)',
          }}
        />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[0.94fr_1.06fr] lg:gap-12 lg:px-10 lg:py-24">
          <div className="teamflow-hero-stagger max-w-xl">
            <div>
              <span className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-indigo-400/35 bg-gradient-to-r from-indigo-500/15 via-violet-500/15 to-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-200 shadow-[0_0_24px_-6px_rgba(99,102,241,0.5)]">
                <span
                  aria-hidden="true"
                  className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                />
                <Sparkles size={13} className="relative z-10 text-indigo-300" />
                <span className="relative z-10">✦ TeamFlow AI 2.0 — Role-Aware Autonomous Workflows</span>
              </span>
            </div>

            <h1 className="mt-6 bg-gradient-to-b from-white via-white to-slate-400 bg-clip-text text-4xl font-semibold leading-[1.05] tracking-[-0.045em] text-transparent sm:text-5xl lg:text-[3.7rem]">
              Autonomous work, governed by precision RBAC.
            </h1>

            <p className="mt-5 max-w-lg text-base leading-7 text-slate-400 sm:text-[17px]">
              Unite sprint execution, real-time team chat, and AI workflows inside a workspace where every prompt, task, and audit log obeys row-level permissions.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/register"
                className="relative inline-flex min-h-12 items-center justify-center gap-2 overflow-hidden rounded-xl bg-white px-6 text-sm font-bold text-[#05070E] shadow-[0_0_32px_-6px_rgba(255,255,255,0.55)] transition duration-200 hover:-translate-y-0.5 hover:bg-slate-100"
              >
                <span
                  aria-hidden="true"
                  className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-indigo-200/40 to-transparent"
                />
                <span className="relative z-10 inline-flex items-center gap-2">
                  Start Free <ArrowRight size={16} />
                </span>
              </Link>
              <a
                href="#command-center"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-6 text-sm font-semibold text-slate-200 backdrop-blur-sm transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
              >
                <Terminal size={15} className="text-indigo-300" />
                Try ⌘K Command Bar
              </a>
            </div>

            <div className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/[0.08] pt-6">
              {HERO_TRUST_METRICS.map((metric) => (
                <div key={metric.label}>
                  <p className="font-mono text-lg font-bold tracking-tight text-white sm:text-xl">{metric.value}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-400">{metric.label}</p>
                </div>
              ))}
            </div>
          </div>

          <HeroRoleConsole />
        </div>
      </section>

      {/* Live AI Command Center (⌘K) Playground */}
      <AiCommandCenterSection reducedMotion={reducedMotion} />

      {/* Upgraded Dark Bento Grid + Live Security Audit & Typing Indicators */}
      <section id="features" className="scroll-mt-20 border-b border-white/[0.08] px-5 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <ScrollReveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-400">Modular architecture</p>
              <h2 className="mt-2.5 bg-gradient-to-b from-white to-slate-300 bg-clip-text text-3xl font-semibold tracking-[-0.04em] text-transparent sm:text-4xl">
                Built for velocity. Hardened for control.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-slate-400">
              Hover any card for spotlight illumination and interact with live RBAC, chat, and sprint states.
            </p>
          </ScrollReveal>

          <div className="mt-10 grid gap-5 lg:grid-cols-6">
            {/* Card 1: Granular RBAC Matrix */}
            <SpotlightCard delayMs={0} className="lg:col-span-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.15em] text-indigo-300">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-400/25 bg-indigo-500/15 text-indigo-300 shadow-[0_0_20px_-6px_rgba(99,102,241,0.7)]">
                      <SlidersHorizontal size={15} />
                    </span>
                    Granular RBAC Matrix
                  </span>
                  <span className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-200">
                    Interactive
                  </span>
                </div>
                <h3 className="mt-4 text-xl font-semibold tracking-tight text-white">Live permission policy toggles.</h3>
                <p className="mt-1.5 text-sm text-slate-400">
                  Flip View, Edit, and Admin controls across modules to preview fine-grained access rules.
                </p>
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-white/[0.08] bg-[#070B14]">
                <div className="grid grid-cols-[1.4fr_repeat(3,minmax(0,0.6fr))] border-b border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Module</span>
                  <span className="text-center">View</span>
                  <span className="text-center">Edit</span>
                  <span className="text-center">Admin</span>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {bentoMatrix.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-[1.4fr_repeat(3,minmax(0,0.6fr))] items-center px-4 py-3 text-xs"
                    >
                      <span className="font-semibold text-slate-200">{row.module}</span>
                      {(['view', 'edit', 'admin'] as MatrixCol[]).map((col) => {
                        const enabled = row[col]
                        return (
                          <div key={col} className="flex justify-center">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabled}
                              aria-label={`${row.module} ${col}`}
                              onClick={() => toggleMatrixCell(row.id, col)}
                              className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors duration-300 ${
                                enabled ? 'border-indigo-400/50 bg-indigo-500' : 'border-white/10 bg-slate-800'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                                  enabled ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </SpotlightCard>

            {/* Card 2: Role-Grounded AI Assistant */}
            <SpotlightCard delayMs={90} className="lg:col-span-3">
              <div>
                <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.15em] text-violet-300">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-violet-400/25 bg-violet-500/15 text-violet-300 shadow-[0_0_20px_-6px_rgba(139,92,246,0.7)]">
                    <BrainCircuit size={15} />
                  </span>
                  Role-Grounded AI Assistant
                </span>
                <h3 className="mt-4 text-xl font-semibold tracking-tight text-white">
                  Context-aware briefs with zero leakage.
                </h3>
                <p className="mt-1.5 text-sm text-slate-400">
                  Ask about sprints, blockers, or workload—responses never expose rows outside your role.
                </p>
              </div>

              <div className="mt-6 space-y-3 rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-300">
                  <span className="flex items-center gap-2 truncate">
                    <Sparkles size={13} className="shrink-0 text-violet-300" />
                    &ldquo;Summarize Q4 blockers for my accessible projects&rdquo;
                  </span>
                  <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">⌘K</span>
                </div>

                <div className="rounded-xl border border-violet-400/20 bg-violet-500/[0.07] p-3.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-violet-200">Synthesized Brief</span>
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-300">
                      Zero-Leakage
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-slate-200">
                    2 blockers cleared in <strong className="text-white">Core API</strong>. Design handoff (TF-104) is awaiting review from Maya Kim.
                  </p>
                </div>
              </div>
            </SpotlightCard>

            {/* Card 3: Live Real-Time Audit & Security Log Ticker */}
            <SpotlightCard delayMs={180} className="lg:col-span-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.15em] text-cyan-300">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-cyan-400/25 bg-cyan-500/15 text-cyan-300 shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]">
                      <Activity size={15} />
                    </span>
                    Live Audit Stream
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                    </span>
                    LIVE
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-white">Real-time security event feed.</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-400">
                  Continuous ticker tracking role mutations, RLS checks, and signed asset access.
                </p>
              </div>

              <div className="mt-5 space-y-2 rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
                {liveAuditItems.map((event, index) => (
                  <div
                    key={event.seqKey}
                    className={`flex items-center justify-between gap-3 rounded-lg border border-white/[0.04] bg-white/[0.02] px-3 py-2 text-[11px] ${
                      index === 0 ? 'teamflow-audit-enter border-emerald-400/20' : ''
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 text-slate-300">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${event.tone}`} />
                      <span className="truncate">{event.text}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">{event.time}</span>
                  </div>
                ))}
              </div>
            </SpotlightCard>

            {/* Card 4: Real-Time Team Chat with Live Typing Indicator */}
            <SpotlightCard delayMs={260} className="lg:col-span-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.15em] text-sky-300">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-sky-400/25 bg-sky-500/15 text-sky-300 shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)]">
                      <MessageCircle size={15} />
                    </span>
                    Real-Time Team Chat
                  </span>
                  <span className="text-[10.5px] font-semibold text-emerald-300">4 online</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-white">Channel threads with role badges.</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-400">
                  Private project channels with presence, reactions, and live typing signals.
                </p>
              </div>

              <div className="mt-5 space-y-2.5 rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
                <div className="flex items-center justify-between border-b border-white/[0.07] pb-2 text-[11px]">
                  <span className="font-mono font-semibold text-white"># product-launch</span>
                  <span className="text-slate-500">Scoped members</span>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-white">Maya Kim</span>
                      <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200">
                        PM
                      </span>
                    </div>
                    <p className="mt-1 text-slate-300">RLS checks passed on staging—ready for release.</p>
                  </div>

                  {/* Animated 3-dot Typing Bounce Indicator */}
                  <div className="flex items-center gap-2 px-1 pt-0.5 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 motion-safe:animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 motion-safe:animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 motion-safe:animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                    <span className="italic text-slate-400">Alex is typing...</span>
                  </div>
                </div>
              </div>
            </SpotlightCard>

            {/* Card 5: Sprint & Task Velocity */}
            <SpotlightCard delayMs={340} className="lg:col-span-3">
              <div>
                <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.15em] text-indigo-300">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-400/25 bg-indigo-500/15 text-indigo-300 shadow-[0_0_20px_-6px_rgba(99,102,241,0.65)]">
                    <CheckSquare size={15} />
                  </span>
                  Sprint Velocity
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-white">Interactive task flow.</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-400">
                  Click any status badge to cycle completion and watch sprint velocity update.
                </p>
              </div>

              <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
                <div className="mb-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Release progress</span>
                    <span className="font-mono font-bold text-white">{sprintPercent}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${sprintPercent}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  {sprintTasks.map((task) => {
                    const pillTone =
                      task.status === 'Completed'
                        ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                        : task.status === 'In Review'
                          ? 'border-amber-400/30 bg-amber-500/15 text-amber-200'
                          : 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200'
                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="mr-1.5 font-mono text-[10px] text-slate-500">{task.code}</span>
                          <span className="font-medium text-slate-200">{task.title}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => cycleSprintStatus(task.id)}
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition hover:opacity-80 ${pillTone}`}
                        >
                          {task.status}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </SpotlightCard>

            {/* Card 6: Smart Workload Balancer with Shimmer & Scroll-Animated Capacity Fill */}
            <SpotlightCard delayMs={420} className="lg:col-span-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.15em] text-emerald-300">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-400/25 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_-6px_rgba(16,185,129,0.65)]">
                      <Zap size={15} />
                    </span>
                    Smart Workload Balancer
                  </span>
                  <button
                    type="button"
                    onClick={() => setRebalanceApplied((prev) => !prev)}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-semibold text-indigo-200 transition hover:border-indigo-400/40 hover:bg-indigo-500/15"
                  >
                    {rebalanceApplied ? 'Balanced ✓' : 'Auto-balance'}
                  </button>
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-white">Prevent sprint burnout.</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-400">
                  Live capacity meters animate on scroll and rebalance queueable role tasks.
                </p>
              </div>

              <div ref={workloadRef} className="mt-5 space-y-2.5 rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
                {[
                  {
                    initials: 'MK',
                    name: 'Maya Kim',
                    pct: rebalanceApplied ? '74%' : '72%',
                    label: rebalanceApplied ? '74% Optimal' : '72% Optimal',
                    bar: 'bg-emerald-400',
                    pill: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
                  },
                  {
                    initials: 'JD',
                    name: 'Jordan Diaz',
                    pct: rebalanceApplied ? '76%' : '94%',
                    label: rebalanceApplied ? '76% Balanced' : '94% Auto-rebalancing',
                    bar: rebalanceApplied ? 'bg-indigo-400' : 'bg-amber-400',
                    pill: rebalanceApplied
                      ? 'border-indigo-400/30 bg-indigo-500/10 text-indigo-200'
                      : 'border-amber-400/30 bg-amber-500/10 text-amber-200',
                  },
                ].map((member) => (
                  <div key={member.name} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-[9.5px] font-bold text-slate-200">
                          {member.initials}
                        </span>
                        <span className="font-semibold text-slate-200">{member.name}</span>
                      </div>
                      <span className={`rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${member.pill}`}>
                        {member.label}
                      </span>
                    </div>
                    <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`relative h-full overflow-hidden rounded-full transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${member.bar}`}
                        style={{ width: workloadInView ? member.pct : '0%' }}
                      >
                        <span
                          aria-hidden="true"
                          className="teamflow-bar-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </div>
        </div>
      </section>

      {/* 3-Step How It Works Flow with Animated Data-Flow Pulse */}
      <section id="how-it-works" className="scroll-mt-20 border-b border-white/[0.08] px-5 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <ScrollReveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-400">How it works</p>
              <h2 className="mt-2.5 bg-gradient-to-b from-white to-slate-300 bg-clip-text text-3xl font-semibold tracking-[-0.04em] text-transparent sm:text-4xl">
                Three steps to autonomous, scoped delivery.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-slate-400">
              Continuous workflow synchronization from initial setup to AI execution.
            </p>
          </ScrollReveal>

          <div className="relative mt-12 grid gap-6 md:grid-cols-3">
            {/* Animated Data-Flow Connector Track */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16%] right-[16%] top-11 hidden h-[2px] overflow-hidden rounded-full bg-white/[0.08] md:block"
            >
              <div className="teamflow-data-pulse h-full w-24 rounded-full bg-gradient-to-r from-transparent via-cyan-400 to-indigo-400 shadow-[0_0_12px_rgba(34,211,238,0.8)]" />
            </div>

            {HOW_IT_WORKS_STEPS.map(({ step, icon: StepIcon, title, description }, index) => (
              <ScrollReveal key={step} delayMs={index * 100}>
                <article className="relative flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#0B0F1A]/90 p-6 transition hover:border-indigo-500/35">
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-300 shadow-[0_0_24px_-8px_rgba(99,102,241,0.65)]">
                      <StepIcon size={20} />
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] font-bold text-slate-300">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Enterprise Architecture & Compliance Strip */}
      <section id="security" className="scroll-mt-20 border-b border-white/[0.08] px-5 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <ScrollReveal className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-400">Enterprise architecture</p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.035em] text-white sm:text-3xl">
                Security verified at every layer.
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-400">
              Engineered so AI assistants, realtime channels, and APIs share one strict authorization boundary.
            </p>
          </ScrollReveal>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ARCHITECTURE_PILLARS.map(({ icon: Icon, title, detail, accent }, index) => (
              <ScrollReveal key={title} delayMs={index * 90}>
                <div className="h-full rounded-2xl border border-white/[0.08] bg-[#0B0F1A]/90 p-5 transition hover:border-indigo-500/35">
                  <span className={`grid h-10 w-10 place-items-center rounded-xl border ${accent}`}>
                    <Icon size={18} />
                  </span>
                  <h3 className="mt-4 text-sm font-bold text-white">{title}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-slate-400">{detail}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Glowing Dark-Aurora CTA Card */}
      <section className="px-5 py-20 sm:px-8 lg:px-10">
        <ScrollReveal>
          <div className="relative isolate mx-auto max-w-7xl overflow-hidden rounded-3xl border border-indigo-400/25 bg-[#0B0F1A] px-6 py-16 text-center shadow-[0_0_90px_-24px_rgba(99,102,241,0.5)] sm:px-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-20 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:36px_36px]"
            />
            <div
              aria-hidden="true"
              className="teamflow-orb-drift pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_65%_at_50%_0%,rgba(99,102,241,0.34),transparent_70%),radial-gradient(circle_at_80%_85%,rgba(34,211,238,0.16),transparent_55%)]"
            />

            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-300">Start in seconds</p>
            <h2 className="mx-auto mt-3 max-w-2xl bg-gradient-to-b from-white to-slate-300 bg-clip-text text-3xl font-semibold tracking-[-0.04em] text-transparent sm:text-4xl">
              Autonomous execution meets enterprise control.
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
              Create your TeamFlow workspace with granular RBAC, real-time chat, and AI workflows built in.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/register"
                className="relative inline-flex min-h-12 items-center gap-2 overflow-hidden rounded-xl bg-white px-6 text-sm font-bold text-[#05070E] shadow-[0_0_32px_-6px_rgba(255,255,255,0.55)] transition hover:-translate-y-0.5 hover:bg-slate-100"
              >
                <span
                  aria-hidden="true"
                  className="teamflow-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-indigo-200/40 to-transparent"
                />
                <span className="relative z-10 inline-flex items-center gap-2">
                  Start Free <ArrowRight size={16} />
                </span>
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-6 text-sm font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.08]"
              >
                Sign in <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Refined 4-Column Enterprise Footer */}
      <footer className="border-t border-white/[0.08] bg-[#05070E]">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Link to="/" aria-label="TeamFlow home" className="inline-flex items-center gap-2.5 text-base font-semibold text-white">
                <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-white/10 text-indigo-300">
                  <Workflow size={16} />
                </span>
                TeamFlow
              </Link>
              <p className="mt-3 max-w-xs text-xs leading-5 text-slate-400">
                AI-native, role-based project management engineered for high-trust engineering and product teams.
              </p>
            </div>

            {FOOTER_COLUMNS.map((column) => (
              <div key={column.heading} className="lg:col-span-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-200">{column.heading}</p>
                <ul className="mt-3.5 space-y-2.5">
                  {column.links.map((item) => (
                    <li key={item.label}>
                      {item.isRoute ? (
                        <Link to={item.href} className="text-xs font-medium text-slate-400 transition hover:text-white">
                          {item.label}
                        </Link>
                      ) : (
                        <a href={item.href} className="text-xs font-medium text-slate-400 transition hover:text-white">
                          {item.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t border-white/[0.08] py-6 sm:flex-row">
            <p className="text-xs text-slate-500">© {currentYear} TeamFlow. All rights reserved.</p>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                All systems operational
              </span>
              <Link to="/login" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white">
                Sign in <ArrowUpRight size={13} />
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  )
}
