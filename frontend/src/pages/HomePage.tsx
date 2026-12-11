import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BrainCircuit,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock3,
  FileText,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
  Workflow,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'

type WorkspaceRoleId = 'admin' | 'manager' | 'developer'
type BentoGovernanceRoleId = 'admin' | 'manager' | 'developer'
type TelemetryWindowId = '14d' | '30d' | '90d'

interface WorkspaceShowcaseRole {
  id: WorkspaceRoleId
  label: string
  firstName: string
  memberName: string
  initials: string
  roleBadge: string
  greeting: string
  showNewProject: boolean
  sidebarSections: {
    heading: string
    items: { label: string; key: string }[]
  }[]
  favorites: { name: string; dotClass: string }[]
  kpis: { title: string; value: string; note: string; trend: string; dotClass: string; trendClass: string }[]
  projects: {
    name: string
    members: string[]
    status: 'In Progress' | 'Completed' | 'Planning'
    doneLabel: string
    percent: number
    stageIndex: number
    accent: 'indigo' | 'emerald'
  }[]
  feedTitle: string
  isLiveFeed: boolean
  feedItems: {
    initials: string
    title: string
    meta: string
    timeOrDue: string
    isUrgent?: boolean
  }[]
  aiContextText: string
  aiAllowedLine: string
  aiMaskedLine: string
  scopeTag: string
}

const SHOWCASE_SPRINT_COLUMNS = ['Sprint 01', 'Sprint 02', 'Sprint 03', 'Release'] as const
const SHOWCASE_MILESTONES = ['Planning', 'In Progress', 'Review', 'Completed'] as const

const WORKSPACE_SHOWCASE_ROLES: WorkspaceShowcaseRole[] = [
  {
    id: 'admin',
    label: 'Admin',
    firstName: 'Bhavin',
    memberName: 'Bhavin Halpati',
    initials: 'BH',
    roleBadge: 'Administrator',
    greeting: 'Real-time workspace telemetry, active sprint tracks, and role-governed AI visibility.',
    showNewProject: true,
    sidebarSections: [
      {
        heading: 'Workspace',
        items: [
          { label: 'Overview', key: 'overview' },
          { label: 'Projects', key: 'projects' },
          { label: 'Tasks', key: 'tasks' },
          { label: 'Team chat', key: 'chat' },
          { label: 'Calendar', key: 'calendar' },
        ],
      },
      {
        heading: 'Tools',
        items: [
          { label: 'AI assistant', key: 'assistant' },
          { label: 'Team workload', key: 'workload' },
        ],
      },
      {
        heading: 'Administration',
        items: [
          { label: 'Team members', key: 'users' },
          { label: 'Roles & permissions', key: 'roles' },
        ],
      },
    ],
    favorites: [
      { name: 'Face Detection System', dotClass: 'bg-indigo-400' },
      { name: 'Event Management System', dotClass: 'bg-emerald-400' },
    ],
    kpis: [
      {
        title: 'Total Users',
        value: '8',
        note: 'Workspace roster',
        trend: '+2 this week',
        dotClass: 'bg-indigo-500',
        trendClass: 'text-indigo-600',
      },
      {
        title: 'Total Projects',
        value: '2',
        note: 'Tracked',
        trend: 'On track',
        dotClass: 'bg-sky-500',
        trendClass: 'text-sky-600',
      },
      {
        title: 'Active Projects',
        value: '1',
        note: 'Running',
        trend: 'In flight',
        dotClass: 'bg-amber-500',
        trendClass: 'text-amber-600',
      },
      {
        title: 'Completed',
        value: '1',
        note: 'Shipped',
        trend: '50% done',
        dotClass: 'bg-emerald-500',
        trendClass: 'text-emerald-600',
      },
      {
        title: 'Total Tasks',
        value: '12',
        note: '8 done',
        trend: '67% done',
        dotClass: 'bg-indigo-500',
        trendClass: 'text-indigo-600',
      },
      {
        title: 'Pending Tasks',
        value: '3',
        note: '1 active',
        trend: '1 active',
        dotClass: 'bg-rose-500',
        trendClass: 'text-rose-600',
      },
    ],
    projects: [
      {
        name: 'Face Detection System',
        members: ['BH', 'KN', 'AN'],
        status: 'In Progress',
        doneLabel: '4/6 tasks',
        percent: 67,
        stageIndex: 1,
        accent: 'indigo',
      },
      {
        name: 'Event Management System',
        members: ['KN', 'AN', 'BH'],
        status: 'Completed',
        doneLabel: '6/6 tasks',
        percent: 100,
        stageIndex: 3,
        accent: 'emerald',
      },
    ],
    feedTitle: 'Recent Activity',
    isLiveFeed: true,
    feedItems: [
      {
        initials: 'AN',
        title: 'Finalize RBAC Matrix Guards',
        meta: 'Aniket Nayka · Face Detection System',
        timeOrDue: '14m ago',
      },
      {
        initials: 'KN',
        title: 'Event Check-in API Audit',
        meta: 'Krishna Nayka · Event Management System',
        timeOrDue: '2h ago',
      },
    ],
    aiContextText: 'AI Context: Full Workspace Access',
    aiAllowedLine: 'All workspace projects, member workload, and RBAC audit events',
    aiMaskedLine: 'No restricted fields masked for Administrator',
    scopeTag: 'All 9 modules, timeline tracks & org audit visible',
  },
  {
    id: 'manager',
    label: 'Project Manager',
    firstName: 'Krishna',
    memberName: 'Krishna Nayka',
    initials: 'KN',
    roleBadge: 'Project Manager',
    greeting: 'Managed sprint timelines, team bandwidth, and live delivery status.',
    showNewProject: false,
    sidebarSections: [
      {
        heading: 'Workspace',
        items: [
          { label: 'Overview', key: 'overview' },
          { label: 'Projects', key: 'projects' },
          { label: 'Tasks', key: 'tasks' },
          { label: 'Team chat', key: 'chat' },
          { label: 'Calendar', key: 'calendar' },
        ],
      },
      {
        heading: 'Tools',
        items: [
          { label: 'AI assistant', key: 'assistant' },
          { label: 'Team workload', key: 'workload' },
        ],
      },
    ],
    favorites: [
      { name: 'Face Detection System', dotClass: 'bg-indigo-400' },
      { name: 'Event Management System', dotClass: 'bg-emerald-400' },
    ],
    kpis: [
      {
        title: 'My Projects',
        value: '2',
        note: 'Managed',
        trend: 'On track',
        dotClass: 'bg-indigo-500',
        trendClass: 'text-indigo-600',
      },
      {
        title: 'Assigned Devs',
        value: '5',
        note: 'Active',
        trend: 'Roster synced',
        dotClass: 'bg-emerald-500',
        trendClass: 'text-emerald-600',
      },
      {
        title: 'Total Tasks',
        value: '9',
        note: 'Managed sprint',
        trend: '56% done',
        dotClass: 'bg-indigo-500',
        trendClass: 'text-indigo-600',
      },
      {
        title: 'Pending',
        value: '2',
        note: 'Queued',
        trend: 'Needs triage',
        dotClass: 'bg-amber-500',
        trendClass: 'text-amber-600',
      },
      {
        title: 'In Progress',
        value: '2',
        note: 'Running',
        trend: 'In flight',
        dotClass: 'bg-sky-500',
        trendClass: 'text-sky-600',
      },
      {
        title: 'Completed',
        value: '5',
        note: 'Shipped',
        trend: '56% done',
        dotClass: 'bg-emerald-500',
        trendClass: 'text-emerald-600',
      },
    ],
    projects: [
      {
        name: 'Face Detection System',
        members: ['KN', 'AN'],
        status: 'In Progress',
        doneLabel: '4/6 tasks',
        percent: 67,
        stageIndex: 1,
        accent: 'indigo',
      },
      {
        name: 'Event Management System',
        members: ['KN', 'AN'],
        status: 'Completed',
        doneLabel: '6/6 tasks',
        percent: 100,
        stageIndex: 3,
        accent: 'emerald',
      },
    ],
    feedTitle: 'Upcoming Deadlines',
    isLiveFeed: false,
    feedItems: [
      {
        initials: 'AN',
        title: 'Face Embedding Pipeline QA',
        meta: 'Face Detection System',
        timeOrDue: 'Dec 14',
        isUrgent: true,
      },
      {
        initials: 'KN',
        title: 'Sprint Workload Calibration',
        meta: 'Face Detection System',
        timeOrDue: 'Dec 16',
        isUrgent: true,
      },
    ],
    aiContextText: 'AI Context: Managed Projects & Workload',
    aiAllowedLine: 'Managed project timelines, tasks, and assigned developer bandwidth',
    aiMaskedLine: 'Admin RBAC matrix, org user billing & security audit logs masked',
    scopeTag: 'Roles & permissions hidden · Managed sprint tracks active',
  },
  {
    id: 'developer',
    label: 'Developer',
    firstName: 'Aniket',
    memberName: 'Aniket Nayka',
    initials: 'AN',
    roleBadge: 'Developer',
    greeting: 'Assigned sprint tracks, active deliverables, and upcoming deadlines.',
    showNewProject: false,
    sidebarSections: [
      {
        heading: 'Workspace',
        items: [
          { label: 'Overview', key: 'overview' },
          { label: 'Projects', key: 'projects' },
          { label: 'Tasks', key: 'tasks' },
          { label: 'Team chat', key: 'chat' },
          { label: 'Calendar', key: 'calendar' },
        ],
      },
      {
        heading: 'Tools',
        items: [{ label: 'AI assistant', key: 'assistant' }],
      },
    ],
    favorites: [
      { name: 'Face Detection System', dotClass: 'bg-indigo-400' },
      { name: 'Event Management System', dotClass: 'bg-emerald-400' },
    ],
    kpis: [
      {
        title: 'Assigned Tasks',
        value: '4',
        note: 'Your queue',
        trend: '50% done',
        dotClass: 'bg-indigo-500',
        trendClass: 'text-indigo-600',
      },
      {
        title: 'To Do',
        value: '1',
        note: 'Ready',
        trend: 'Queued',
        dotClass: 'bg-slate-400',
        trendClass: 'text-slate-600',
      },
      {
        title: 'In Progress',
        value: '1',
        note: 'Sprint work',
        trend: 'In flight',
        dotClass: 'bg-amber-500',
        trendClass: 'text-amber-600',
      },
      {
        title: 'Completed',
        value: '2',
        note: 'Shipped',
        trend: 'Done',
        dotClass: 'bg-emerald-500',
        trendClass: 'text-emerald-600',
      },
      {
        title: 'Upcoming',
        value: '2',
        note: 'Deadlines',
        trend: 'Scheduled',
        dotClass: 'bg-rose-500',
        trendClass: 'text-rose-600',
      },
      {
        title: 'Completion',
        value: '50%',
        note: 'Velocity',
        trend: 'On pace',
        dotClass: 'bg-emerald-500',
        trendClass: 'text-emerald-600',
      },
    ],
    projects: [
      {
        name: 'Face Detection System',
        members: ['AN'],
        status: 'In Progress',
        doneLabel: '1/2 assigned',
        percent: 50,
        stageIndex: 1,
        accent: 'indigo',
      },
      {
        name: 'Event Management System',
        members: ['AN'],
        status: 'Completed',
        doneLabel: '2/2 assigned',
        percent: 100,
        stageIndex: 3,
        accent: 'emerald',
      },
    ],
    feedTitle: 'Upcoming Deadlines',
    isLiveFeed: false,
    feedItems: [
      {
        initials: 'AN',
        title: 'Build Auth & Profile UI',
        meta: 'Face Detection System',
        timeOrDue: 'Dec 14',
        isUrgent: true,
      },
      {
        initials: 'AN',
        title: 'Calendar Deadline Highlight Sync',
        meta: 'Event Management System',
        timeOrDue: 'Dec 16',
        isUrgent: true,
      },
    ],
    aiContextText: 'AI Context: Assigned Tasks Only (RBAC Enforced)',
    aiAllowedLine: 'Tasks & deadlines assigned directly to Aniket Nayka',
    aiMaskedLine: 'Other members’ private workload & admin role controls masked',
    scopeTag: 'Team members & Roles hidden · Assigned tasks only',
  },
]

const SHOWCASE_PILLARS = [
  {
    icon: SlidersHorizontal,
    title: 'Granular RBAC Matrix',
    description: 'Configure view, create, edit, and delete permissions across built-in and custom roles.',
  },
  {
    icon: BrainCircuit,
    title: 'Role-scoped AI assistant',
    description: 'Pre-prompt context filtering ensures each member only queries authorized projects and tasks.',
  },
  {
    icon: ShieldCheck,
    title: 'Live RBAC audit trail',
    description: 'Track permission matrix updates and blocked AI guardrail attempts in real time.',
  },
]

const BENTO_GOVERNANCE_ROLES: Record<
  BentoGovernanceRoleId,
  {
    shortLabel: string
    name: string
    initials: string
    roleTitle: string
    dotClass: string
    badgeClass: string
    permissionsSummary: string
    pills: [string, string]
  }
> = {
  admin: {
    shortLabel: 'Admin',
    name: 'Bhavin Halpati',
    initials: 'BH',
    roleTitle: 'Administrator',
    dotClass: 'bg-emerald-500',
    badgeClass: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
    permissionsSummary: 'Full RBAC matrix control, member roles & org audit trail',
    pills: ['Permissions', 'Audit'],
  },
  manager: {
    shortLabel: 'PM',
    name: 'Krishna Nayka',
    initials: 'KN',
    roleTitle: 'Project Manager',
    dotClass: 'bg-indigo-500',
    badgeClass: 'border-indigo-200/80 bg-indigo-50 text-indigo-700',
    permissionsSummary: 'Managed sprints, task assignments & team capacity calibration',
    pills: ['Sprints', 'Workload'],
  },
  developer: {
    shortLabel: 'Dev',
    name: 'Aniket Nayka',
    initials: 'AN',
    roleTitle: 'Developer',
    dotClass: 'bg-sky-500',
    badgeClass: 'border-sky-200/80 bg-sky-50 text-sky-700',
    permissionsSummary: 'Assigned sprint deliverables, team chat & scoped AI help',
    pills: ['My Tasks', 'AI Scope'],
  },
}

const TELEMETRY_WINDOWS: Record<
  TelemetryWindowId,
  {
    label: string
    kpis: { label: string; value: string; delta: string }[]
    bars: number[]
    breakdown: { role: string; members: number; completed: string; blocks: string }[]
  }
> = {
  '14d': {
    label: 'Last 14 days',
    kpis: [
      { label: 'Active Roles', value: '3', delta: '3 core roles' },
      { label: 'Tasks Completed', value: '1,420', delta: '+18.4% velocity' },
      { label: 'Guardrail Blocks', value: '28', delta: '100% prevented' },
    ],
    bars: [94, 86, 82, 76, 70, 64, 58, 52, 46, 40, 34, 29, 24, 18],
    breakdown: [
      { role: 'Administrator', members: 3, completed: '214', blocks: '0' },
      { role: 'Project Manager', members: 8, completed: '492', blocks: '6' },
      { role: 'Developer', members: 26, completed: '714', blocks: '22' },
    ],
  },
  '30d': {
    label: 'Last 30 days',
    kpis: [
      { label: 'Active Roles', value: '3', delta: 'Zero drift' },
      { label: 'Tasks Completed', value: '3,180', delta: '+24.1% velocity' },
      { label: 'Guardrail Blocks', value: '64', delta: '100% prevented' },
    ],
    bars: [98, 91, 88, 80, 75, 69, 62, 57, 49, 44, 38, 31, 26, 20],
    breakdown: [
      { role: 'Administrator', members: 3, completed: '460', blocks: '0' },
      { role: 'Project Manager', members: 8, completed: '1,090', blocks: '14' },
      { role: 'Developer', members: 26, completed: '1,630', blocks: '50' },
    ],
  },
  '90d': {
    label: 'Last 90 days',
    kpis: [
      { label: 'Active Roles', value: '3', delta: 'Scoped policies' },
      { label: 'Tasks Completed', value: '9,640', delta: '+31.2% velocity' },
      { label: 'Guardrail Blocks', value: '142', delta: '100% prevented' },
    ],
    bars: [96, 93, 89, 84, 79, 73, 68, 60, 54, 48, 42, 36, 28, 22],
    breakdown: [
      { role: 'Administrator', members: 3, completed: '1,120', blocks: '0' },
      { role: 'Project Manager', members: 8, completed: '3,280', blocks: '29' },
      { role: 'Developer', members: 26, completed: '5,240', blocks: '113' },
    ],
  },
}

const TESTIMONIALS = [
  {
    brand: 'Platform Infrastructure Pod',
    podKind: 'infra' as const,
    quote:
      '“TeamFlow ended our permissions sprawl overnight. Our developers get instant AI sprint context while sensitive roadmap metrics stay strictly locked behind RBAC.”',
    author: 'Aniket Nayka',
    role: 'Lead Systems Engineer',
    initials: 'AN',
  },
  {
    brand: 'Cloudscale Product Ops',
    podKind: 'ops' as const,
    quote:
      '“Having the live audit trail right beneath our role matrix gave security sign-off in a single afternoon. Everyone ships faster without second-guessing access.”',
    author: 'Krishna Nayka',
    role: 'Engineering Manager',
    initials: 'KN',
  },
]

const FOOTER_COLUMNS = [
  {
    heading: 'Product',
    links: [
      { label: 'Workspace Showcase', href: '#workspace-showcase', isRoute: false },
      { label: 'Security Bento', href: '#features', isRoute: false },
      { label: 'Team Telemetry', href: '#telemetry', isRoute: false },
      { label: 'Customers', href: '#customers', isRoute: false },
    ],
  },
  {
    heading: 'Governance',
    links: [
      { label: 'Granular RBAC', href: '#workspace-showcase', isRoute: false },
      { label: 'AI Intent Guardrails', href: '#features', isRoute: false },
      { label: 'Audit Trail', href: '#features', isRoute: false },
      { label: 'Workload Balancing', href: '#telemetry', isRoute: false },
    ],
  },
  {
    heading: 'Workspace',
    links: [
      { label: 'Create Account', href: '/register', isRoute: true },
      { label: 'Sign In', href: '/login', isRoute: true },
      { label: 'Reset Password', href: '/forgot-password', isRoute: true },
    ],
  },
  {
    heading: 'Security',
    links: [
      { label: 'Access Policies', href: '#workspace-showcase', isRoute: false },
      { label: 'Zero-Leakage Context', href: '#features', isRoute: false },
      { label: 'Audit Verification', href: '#telemetry', isRoute: false },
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

function useScrollReveal<T extends HTMLElement>(threshold = 0.12) {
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
      { threshold, rootMargin: '0px 0px -24px 0px' },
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
  threshold = 0.12,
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
        isShown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}

function SpotlightTiltDarkCard({
  children,
  className = '',
  cardClassName = 'rounded-2xl border-slate-900/15 bg-[#09090B] p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.28)] hover:border-indigo-400/40 hover:shadow-[0_28px_70px_-20px_rgba(15,23,42,0.36)]',
  spotlightRoundedClass = 'rounded-2xl',
  spotlightTheme = 'dark',
  delayMs = 0,
}: {
  children: ReactNode
  className?: string
  cardClassName?: string
  spotlightRoundedClass?: string
  spotlightTheme?: 'dark' | 'light'
  delayMs?: number
}) {
  const cardRef = useRef<HTMLElement>(null)
  const pointerRafRef = useRef(0)
  const { ref: revealRef, isShown } = useScrollReveal<HTMLDivElement>(0.12)

  useEffect(() => {
    return () => {
      if (pointerRafRef.current) window.cancelAnimationFrame(pointerRafRef.current)
    }
  }, [])

  const handleMouseMove = (event: MouseEvent<HTMLElement>) => {
    const clientX = event.clientX
    const clientY = event.clientY
    if (pointerRafRef.current) return
    pointerRafRef.current = window.requestAnimationFrame(() => {
      pointerRafRef.current = 0
      const card = cardRef.current
      if (!card) return
      const rect = card.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      const nx = rect.width ? x / rect.width - 0.5 : 0
      const ny = rect.height ? y / rect.height - 0.5 : 0
      card.style.setProperty('--spot-x', `${x}px`)
      card.style.setProperty('--spot-y', `${y}px`)
      card.style.setProperty('--tilt-rx', `${(-ny * 5.5).toFixed(2)}deg`)
      card.style.setProperty('--tilt-ry', `${(nx * 5.5).toFixed(2)}deg`)
    })
  }

  const handleMouseLeave = () => {
    if (pointerRafRef.current) {
      window.cancelAnimationFrame(pointerRafRef.current)
      pointerRafRef.current = 0
    }
    const card = cardRef.current
    if (!card) return
    card.style.setProperty('--tilt-rx', '0deg')
    card.style.setProperty('--tilt-ry', '0deg')
  }

  const innerGlow =
    spotlightTheme === 'light'
      ? 'radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(99, 102, 241, 0.08), rgba(14, 165, 233, 0.05) 38%, transparent 68%)'
      : 'radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255, 255, 255, 0.06), rgba(99, 102, 241, 0.06) 35%, transparent 65%)'
  const borderGlow =
    spotlightTheme === 'light'
      ? 'radial-gradient(300px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(99, 102, 241, 0.35), transparent 62%)'
      : 'radial-gradient(300px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(165, 180, 252, 0.55), transparent 60%)'

  return (
    <div
      ref={revealRef}
      style={{ transitionDelay: isShown ? `${delayMs}ms` : '0ms' }}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none ${
        isShown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
      } ${className}`}
    >
      <article
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transformStyle: 'preserve-3d',
          transform: 'perspective(1000px) rotateX(var(--tilt-rx, 0deg)) rotateY(var(--tilt-ry, 0deg))',
        }}
        className={`group relative flex h-full flex-col justify-between border transition-[transform,border-color,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:!transform-none ${cardClassName}`}
      >
        {/* Radial Spotlight Inner Glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden ${spotlightRoundedClass} opacity-0 transition-opacity duration-300 group-hover:opacity-100`}
          style={{ background: innerGlow }}
        />
        {/* Radial Spotlight 1px Border Illumination */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden ${spotlightRoundedClass} opacity-0 transition-opacity duration-300 group-hover:opacity-100`}
          style={{
            padding: '1px',
            background: borderGlow,
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
        <div className="relative z-10 flex h-full flex-col justify-between [transform-style:preserve-3d]">
          {children}
        </div>
      </article>
    </div>
  )
}

/**
 * GPU-accelerated 3D Rotating Dotted Earth Sphere Canvas (Stripe / GitHub style)
 * adapted for TeamFlow's crisp Light Mode Hero.
 */
function HeroGlobeCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    interface GlobePoint {
      x: number
      y: number
      z: number
      size: number
      isIndigo: boolean
      isHub: boolean
    }

    interface ArcLink {
      a: [number, number, number]
      b: [number, number, number]
      elevation: number
      speed: number
      phase: number
    }

    const spherePoints: GlobePoint[] = []
    const totalPoints = 1080
    const goldenAngle = Math.PI * (3 - Math.sqrt(5))

    const toUnitVec = (latDeg: number, lonDeg: number): [number, number, number] => {
      const lat = (latDeg * Math.PI) / 180
      const lon = (lonDeg * Math.PI) / 180
      const cosLat = Math.cos(lat)
      return [cosLat * Math.sin(lon), Math.sin(lat), cosLat * Math.cos(lon)]
    }

    // Spherical harmonic land/cluster signal so nodes form recognizable digital continents
    const landClusterScore = (x: number, y: number, z: number) => {
      const lat = Math.asin(Math.max(-1, Math.min(1, y)))
      const lon = Math.atan2(x, z)
      const continentWave =
        Math.sin(lon * 2.1 + 0.6) * Math.cos(lat * 2.3 - 0.35) +
        0.55 * Math.cos(lon * 3.8 - lat * 1.9 + 1.1) +
        0.35 * Math.sin(lat * 4.5 + lon * 1.4)
      return continentWave
    }

    for (let i = 0; i < totalPoints; i += 1) {
      const y = 1 - (i / (totalPoints - 1)) * 2
      const ringRadius = Math.sqrt(Math.max(0, 1 - y * y))
      const theta = goldenAngle * i
      const x = Math.cos(theta) * ringRadius
      const z = Math.sin(theta) * ringRadius
      const cluster = landClusterScore(x, y, z)

      // Thin out extreme deep-ocean zones slightly to suggest continental clusters while keeping full sphere outline
      if (cluster < -0.58 && i % 3 !== 0) continue

      const isContinent = cluster > 0.08
      const isIndigo = isContinent ? i % 3 === 0 : i % 7 === 0
      const isHub = isContinent && i % 37 === 0

      spherePoints.push({
        x,
        y,
        z,
        size: isHub ? 2.85 : isContinent ? 2.05 : 1.5,
        isIndigo,
        isHub,
      })
    }

    // Generate smaller Fibonacci sphere points shared across the 4 corner mini-globes
    const miniPointCount = 150
    const miniSpherePoints: { x: number; y: number; z: number; size: number; isIndigo: boolean }[] = []
    for (let i = 0; i < miniPointCount; i += 1) {
      const y = 1 - (i / (miniPointCount - 1)) * 2
      const ringR = Math.sqrt(Math.max(0, 1 - y * y))
      const theta = goldenAngle * i
      miniSpherePoints.push({
        x: Math.cos(theta) * ringR,
        y,
        z: Math.sin(theta) * ringR,
        size: i % 5 === 0 ? 1.85 : 1.35,
        isIndigo: i % 3 === 0,
      })
    }

    const cornerPods = [
      {
        label: 'Admin Node',
        sideX: -1,
        sideY: -1,
        spinSpeed: 0.34,
        tiltRad: 0.28,
        rollRad: -0.14,
        phase: 0.1,
        packetSpeed: 0.32,
      },
      {
        label: 'PM Node',
        sideX: 1,
        sideY: -1,
        spinSpeed: -0.29,
        tiltRad: -0.22,
        rollRad: 0.16,
        phase: 0.35,
        packetSpeed: 0.27,
      },
      {
        label: 'Dev Pod',
        sideX: -1,
        sideY: 1,
        spinSpeed: 0.26,
        tiltRad: -0.3,
        rollRad: 0.12,
        phase: 0.62,
        packetSpeed: 0.35,
      },
      {
        label: 'AI Guardrail',
        sideX: 1,
        sideY: 1,
        spinSpeed: -0.38,
        tiltRad: 0.24,
        rollRad: -0.18,
        phase: 0.85,
        packetSpeed: 0.3,
      },
    ] as const

    // 4 elevated global team collaboration arcs between key role regions
    const globalArcs: ArcLink[] = [
      { a: toUnitVec(38, -96), b: toUnitVec(51, 8), elevation: 0.24, speed: 0.28, phase: 0.1 },
      { a: toUnitVec(51, 8), b: toUnitVec(21, 78), elevation: 0.22, speed: 0.24, phase: 0.42 },
      { a: toUnitVec(21, 78), b: toUnitVec(35, 139), elevation: 0.2, speed: 0.31, phase: 0.72 },
      { a: toUnitVec(35, 139), b: toUnitVec(37, -122), elevation: 0.26, speed: 0.22, phase: 0.56 },
    ]

    let isInView = true
    let isDocHidden = typeof document !== 'undefined' ? document.hidden : false
    let rafId = 0
    let activeElapsed = reducedMotion ? 1.1 : 0
    let lastTimestamp = performance.now()

    const projectPoint = (
      vx: number,
      vy: number,
      vz: number,
      sinYaw: number,
      cosYaw: number,
      sinPitch: number,
      cosPitch: number,
      sinRoll: number,
      cosRoll: number,
      radius: number,
      fov: number,
      centerX: number,
      centerY: number,
    ) => {
      // Rotate around Y-axis (continuous Earth spin)
      const x1 = vx * cosYaw + vz * sinYaw
      const z1 = -vx * sinYaw + vz * cosYaw
      const y1 = vy

      // Rotate around X-axis (~15 deg Earth axial tilt + subtle mouse Y)
      const y2 = y1 * cosPitch - z1 * sinPitch
      const z2 = y1 * sinPitch + z1 * cosPitch
      const x2 = x1

      // Slight axial roll tilt
      const x3 = x2 * cosRoll - y2 * sinRoll
      const y3 = x2 * sinRoll + y2 * cosRoll
      const z3 = z2

      const worldZ = z3 * radius
      const scale = fov / (fov - worldZ * 0.45)
      return {
        sx: centerX + x3 * radius * scale,
        sy: centerY - y3 * radius * scale,
        zNorm: z3, // +1 nearest viewer, -1 furthest back
        scale,
      }
    }

    const drawScene = (elapsed: number) => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return

      const m = mouseRef.current
      m.x += (m.targetX - m.x) * 0.05
      m.y += (m.targetY - m.y) * 0.05

      ctx.clearRect(0, 0, width, height)

      // Responsive 3D globe radius (~320-375px on desktop, scaled smoothly on mobile)
      const radius = Math.min(370, Math.max(195, Math.min(width * 0.4, height * 0.62)))
      const centerX = width * 0.5 + m.x * 14
      const centerY = height * 0.58 + m.y * 10
      const fov = 960

      // Soft ambient indigo/slate spherical backdrop glow
      const halo = ctx.createRadialGradient(centerX, centerY, radius * 0.15, centerX, centerY, radius * 1.32)
      halo.addColorStop(0, 'rgba(79, 70, 229, 0.10)')
      halo.addColorStop(0.55, 'rgba(99, 102, 241, 0.05)')
      halo.addColorStop(1, 'rgba(250, 250, 252, 0)')
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, width, height)

      // Faint horizon ring outline for crisp enterprise globe framing
      ctx.beginPath()
      ctx.arc(centerX, centerY, radius * 1.01, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.07)'
      ctx.lineWidth = 1
      ctx.stroke()

      const yaw = elapsed * 0.17 + m.x * 0.36
      const pitch = (15 * Math.PI) / 180 + m.y * 0.16
      const roll = -0.09 + m.x * 0.04

      const sinYaw = Math.sin(yaw)
      const cosYaw = Math.cos(yaw)
      const sinPitch = Math.sin(pitch)
      const cosPitch = Math.cos(pitch)
      const sinRoll = Math.sin(roll)
      const cosRoll = Math.cos(roll)

      // Back-to-front painter sorting pass for accurate spherical depth
      const projectedDots = spherePoints.map((pt) => {
        const p = projectPoint(
          pt.x,
          pt.y,
          pt.z,
          sinYaw,
          cosYaw,
          sinPitch,
          cosPitch,
          sinRoll,
          cosRoll,
          radius,
          fov,
          centerX,
          centerY,
        )
        return { ...p, size: pt.size, isIndigo: pt.isIndigo, isHub: pt.isHub }
      })
      projectedDots.sort((a, b) => a.zNorm - b.zNorm)

      for (const dot of projectedDots) {
        if (dot.sx < -12 || dot.sx > width + 12 || dot.sy < -12 || dot.sy > height + 12) continue

        // Normalized depth 0 (far back) -> 1 (front-facing center)
        const depth = Math.max(0, Math.min(1, (dot.zNorm + 1) * 0.5))
        const dotRadius = dot.size * (0.55 + depth * 0.72) * dot.scale

        if (dot.isIndigo) {
          const alpha = 0.1 + Math.pow(depth, 1.55) * 0.72
          if (dot.isHub && depth > 0.58) {
            ctx.beginPath()
            ctx.arc(dot.sx, dot.sy, dotRadius * 2.2, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(79, 70, 229, ${(alpha * 0.22).toFixed(3)})`
            ctx.fill()
          }
          ctx.beginPath()
          ctx.arc(dot.sx, dot.sy, dotRadius, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(79, 70, 229, ${Math.min(0.84, alpha).toFixed(3)})`
          ctx.fill()
        } else {
          const alpha = 0.05 + Math.pow(depth, 1.45) * 0.44
          ctx.beginPath()
          ctx.arc(dot.sx, dot.sy, dotRadius, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(15, 23, 42, ${alpha.toFixed(3)})`
          ctx.fill()
        }
      }

      // Draw 4 subtle orbital collaboration arcs + live traveling pulse dots
      const arcSteps = 34
      for (const arc of globalArcs) {
        const arcCoords: { sx: number; sy: number; zNorm: number }[] = []
        for (let step = 0; step <= arcSteps; step += 1) {
          const t = step / arcSteps
          // Linear spherical interpolation + normalization onto lifted orbital arc
          const lx = arc.a[0] * (1 - t) + arc.b[0] * t
          const ly = arc.a[1] * (1 - t) + arc.b[1] * t
          const lz = arc.a[2] * (1 - t) + arc.b[2] * t
          const len = Math.hypot(lx, ly, lz) || 1
          const lift = 1 + arc.elevation * Math.sin(Math.PI * t)
          const p = projectPoint(
            (lx / len) * lift,
            (ly / len) * lift,
            (lz / len) * lift,
            sinYaw,
            cosYaw,
            sinPitch,
            cosPitch,
            sinRoll,
            cosRoll,
            radius,
            fov,
            centerX,
            centerY,
          )
          arcCoords.push({ sx: p.sx, sy: p.sy, zNorm: p.zNorm })
        }

        // Draw arc segments weighted by spherical depth so back-side arcs fade naturally
        ctx.lineWidth = 1.25
        for (let step = 0; step < arcSteps; step += 1) {
          const p1 = arcCoords[step]
          const p2 = arcCoords[step + 1]
          const avgZ = (p1.zNorm + p2.zNorm) * 0.5
          if (avgZ < -0.25) continue
          const segAlpha = Math.max(0.04, Math.min(0.42, (avgZ + 0.25) * 0.34))
          ctx.beginPath()
          ctx.moveTo(p1.sx, p1.sy)
          ctx.lineTo(p2.sx, p2.sy)
          ctx.strokeStyle = `rgba(79, 70, 229, ${segAlpha.toFixed(3)})`
          ctx.stroke()
        }

        // Endpoint node markers on globe surface
        for (const endIdx of [0, arcSteps]) {
          const ep = arcCoords[endIdx]
          if (ep.zNorm > -0.05) {
            const epAlpha = 0.32 + Math.max(0, ep.zNorm) * 0.55
            ctx.beginPath()
            ctx.arc(ep.sx, ep.sy, 3.1, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(79, 70, 229, ${epAlpha.toFixed(3)})`
            ctx.fill()
          }
        }

        // Traveling signal pulse dot along the orbital arc
        const pulseT = (elapsed * arc.speed + arc.phase) % 1
        const exactIdx = pulseT * arcSteps
        const idx0 = Math.min(arcSteps - 1, Math.floor(exactIdx))
        const frac = exactIdx - idx0
        const p0 = arcCoords[idx0]
        const p1 = arcCoords[idx0 + 1]
        const pulseZ = p0.zNorm + (p1.zNorm - p0.zNorm) * frac
        if (pulseZ > -0.1) {
          const px = p0.sx + (p1.sx - p0.sx) * frac
          const py = p0.sy + (p1.sy - p0.sy) * frac
          const pulseAlpha = Math.min(0.95, 0.45 + Math.max(0, pulseZ) * 0.5)

          ctx.beginPath()
          ctx.arc(px, py, 6.2, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(79, 70, 229, ${(pulseAlpha * 0.22).toFixed(3)})`
          ctx.fill()

          ctx.beginPath()
          ctx.arc(px, py, 2.7, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(79, 70, 229, ${pulseAlpha.toFixed(3)})`
          ctx.fill()
        }
      }

      // 4 Outer Corner Mini-Globes + Live Bidirectional Data Streams (Desktop >= 900px)
      if (width >= 900) {
        const podRadius = Math.min(72, Math.max(54, width * 0.05))
        const horizontalSpan = Math.min(width * 0.39, 540)
        const verticalOffsetTop = Math.max(podRadius + 46, height * 0.21)
        const verticalOffsetBottom = Math.min(height - podRadius - 42, height * 0.79)

        for (const pod of cornerPods) {
          const podX = width * 0.5 + pod.sideX * horizontalSpan + m.x * 7 * pod.sideX
          const podY = (pod.sideY < 0 ? verticalOffsetTop : verticalOffsetBottom) + m.y * 5 * pod.sideY

          // Curved connection line from corner mini-globe inner flank to central Earth perimeter
          const dx = centerX - podX
          const dy = centerY - podY
          const dist = Math.hypot(dx, dy) || 1
          const ux = dx / dist
          const uy = dy / dist

          const startX = podX + ux * (podRadius + 4)
          const startY = podY + uy * (podRadius + 4)
          const endX = centerX - ux * (radius * 0.94)
          const endY = centerY - uy * (radius * 0.94)

          // Arch curve away from center text toward outer vertical rim cleanly
          const midX = (startX + endX) * 0.5
          const midY = (startY + endY) * 0.5
          const perpX = -uy * pod.sideX * pod.sideY * 48
          const perpY = ux * pod.sideX * pod.sideY * 48
          const ctrlX = midX + perpX
          const ctrlY = midY + perpY

          ctx.beginPath()
          ctx.moveTo(startX, startY)
          ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY)
          ctx.strokeStyle = 'rgba(99, 102, 241, 0.22)'
          ctx.lineWidth = 1.25
          ctx.stroke()

          // Dual bidirectional animated light packets traveling back and forth along the stream
          const cycle = (elapsed * pod.packetSpeed + pod.phase) % 2
          const pingPongT = cycle <= 1 ? cycle : 2 - cycle
          const invT = 1 - pingPongT
          const packetX = invT * invT * startX + 2 * invT * pingPongT * ctrlX + pingPongT * pingPongT * endX
          const packetY = invT * invT * startY + 2 * invT * pingPongT * ctrlY + pingPongT * pingPongT * endY

          ctx.beginPath()
          ctx.arc(packetX, packetY, 5.5, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(79, 70, 229, 0.22)'
          ctx.fill()

          ctx.beginPath()
          ctx.arc(packetX, packetY, 2.5, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(79, 70, 229, 0.90)'
          ctx.fill()

          // Subtle ambient glow & pulsing outer orbital ring around corner mini-globe
          const podGlow = ctx.createRadialGradient(podX, podY, podRadius * 0.15, podX, podY, podRadius * 1.45)
          podGlow.addColorStop(0, 'rgba(79, 70, 229, 0.12)')
          podGlow.addColorStop(1, 'rgba(250, 250, 252, 0)')
          ctx.fillStyle = podGlow
          ctx.beginPath()
          ctx.arc(podX, podY, podRadius * 1.45, 0, Math.PI * 2)
          ctx.fill()

          const pulseScale = 1.11 + Math.sin(elapsed * 2.2 + pod.phase * Math.PI * 2) * 0.035
          ctx.beginPath()
          ctx.arc(podX, podY, podRadius * pulseScale, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(79, 70, 229, 0.18)'
          ctx.lineWidth = 1
          ctx.stroke()

          ctx.beginPath()
          ctx.arc(podX, podY, podRadius, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)'
          ctx.lineWidth = 1
          ctx.stroke()

          // Rotate and paint 3D depth-sorted dots on the corner mini-globe
          const podYaw = elapsed * pod.spinSpeed + m.x * 0.45 + pod.phase * 4
          const podPitch = pod.tiltRad + m.y * 0.22
          const podRoll = pod.rollRad
          const pSinYaw = Math.sin(podYaw)
          const pCosYaw = Math.cos(podYaw)
          const pSinPitch = Math.sin(podPitch)
          const pCosPitch = Math.cos(podPitch)
          const pSinRoll = Math.sin(podRoll)
          const pCosRoll = Math.cos(podRoll)

          const projectedMini = miniSpherePoints
            .map((pt) => {
              const proj = projectPoint(
                pt.x,
                pt.y,
                pt.z,
                pSinYaw,
                pCosYaw,
                pSinPitch,
                pCosPitch,
                pSinRoll,
                pCosRoll,
                podRadius,
                420,
                podX,
                podY,
              )
              return { ...proj, size: pt.size, isIndigo: pt.isIndigo }
            })
            .sort((a, b) => a.zNorm - b.zNorm)

          for (const dot of projectedMini) {
            const depth = Math.max(0, Math.min(1, (dot.zNorm + 1) * 0.5))
            const rDot = dot.size * (0.58 + depth * 0.65) * dot.scale
            ctx.beginPath()
            ctx.arc(dot.sx, dot.sy, rDot, 0, Math.PI * 2)
            if (dot.isIndigo) {
              const alpha = 0.14 + Math.pow(depth, 1.45) * 0.68
              ctx.fillStyle = `rgba(79, 70, 229, ${Math.min(0.8, alpha).toFixed(3)})`
            } else {
              const alpha = 0.08 + Math.pow(depth, 1.4) * 0.42
              ctx.fillStyle = `rgba(15, 23, 42, ${alpha.toFixed(3)})`
            }
            ctx.fill()
          }

          // Minimal floating pill badge directly beneath corner mini-globe
          ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif'
          const textWidth = ctx.measureText(pod.label).width
          const pillW = textWidth + 24
          const pillH = 20
          const pillX = podX - pillW * 0.5
          const pillY = podY + podRadius + 10
          const pillR = 10

          ctx.beginPath()
          ctx.moveTo(pillX + pillR, pillY)
          ctx.lineTo(pillX + pillW - pillR, pillY)
          ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + pillR)
          ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - pillR, pillY + pillH)
          ctx.lineTo(pillX + pillR, pillY + pillH)
          ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillR)
          ctx.quadraticCurveTo(pillX, pillY, pillX + pillR, pillY)
          ctx.closePath()
          ctx.fillStyle = 'rgba(255, 255, 255, 0.90)'
          ctx.fill()
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.10)'
          ctx.lineWidth = 1
          ctx.stroke()

          // Active green/indigo indicator dot inside pill
          ctx.beginPath()
          ctx.arc(pillX + 9, pillY + pillH * 0.5, 2.4, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(79, 70, 229, 0.90)'
          ctx.fill()

          ctx.fillStyle = '#0F172A'
          ctx.textBaseline = 'middle'
          ctx.fillText(pod.label, pillX + 16, pillY + pillH * 0.5 + 0.5)
        }
      }
    }

    const renderLoop = (now: number) => {
      rafId = 0
      if (!isInView || isDocHidden || reducedMotion) return
      const delta = Math.min(0.05, Math.max(0, (now - lastTimestamp) * 0.001))
      lastTimestamp = now
      activeElapsed += delta
      drawScene(activeElapsed)
      rafId = window.requestAnimationFrame(renderLoop)
    }

    const syncLoop = () => {
      if (isInView && !isDocHidden && !reducedMotion) {
        if (!rafId) {
          lastTimestamp = performance.now()
          rafId = window.requestAnimationFrame(renderLoop)
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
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
      drawScene(activeElapsed)
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })

    const onPointerMove = (event: globalThis.MouseEvent) => {
      if (!isInView || isDocHidden || reducedMotion) return
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      mouseRef.current.targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2
      mouseRef.current.targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2
    }
    window.addEventListener('mousemove', onPointerMove, { passive: true })

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInView = Boolean(entry?.isIntersecting)
        syncLoop()
      },
      { rootMargin: '120px' },
    )
    observer.observe(canvas)

    const onVisibilityChange = () => {
      isDocHidden = document.hidden
      syncLoop()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    syncLoop()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onPointerMove)
    }
  }, [reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full will-change-transform"
    />
  )
}

/**
 * Subtle vertical indigo/slate rising light streaks for the light-mode bottom CTA banner.
 */
function BottomBeamCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const streaks = Array.from({ length: 52 }, (_, idx) => ({
      xNorm: ((idx * 37) % 100) / 100,
      yNorm: ((idx * 53) % 100) / 100,
      len: 18 + (idx % 5) * 10,
      speed: 0.04 + (idx % 7) * 0.014,
      alpha: 0.14 + (idx % 4) * 0.07,
      indigo: idx % 2 === 0,
    }))

    let isInView = false
    let isDocHidden = typeof document !== 'undefined' ? document.hidden : false
    let rafId = 0
    let activeElapsed = 0
    let lastTimestamp = performance.now()

    const drawFrame = (elapsed: number) => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return

      ctx.clearRect(0, 0, width, height)

      for (const s of streaks) {
        const yPos = ((s.yNorm - elapsed * s.speed) % 1 + 1) % 1
        const x = s.xNorm * width
        const y = yPos * height
        const edgeFade = 1 - Math.abs(s.xNorm - 0.5) * 1.45
        const finalAlpha = Math.max(0.03, s.alpha * Math.max(0.2, edgeFade))

        const grad = ctx.createLinearGradient(x, y, x, y + s.len)
        const rgb = s.indigo ? '79, 70, 229' : '100, 116, 139'
        grad.addColorStop(0, `rgba(${rgb}, 0)`)
        grad.addColorStop(0.5, `rgba(${rgb}, ${finalAlpha.toFixed(3)})`)
        grad.addColorStop(1, `rgba(${rgb}, 0)`)

        ctx.strokeStyle = grad
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + s.len)
        ctx.stroke()
      }
    }

    const renderLoop = (now: number) => {
      rafId = 0
      if (!isInView || isDocHidden || reducedMotion) return
      const delta = Math.min(0.05, Math.max(0, (now - lastTimestamp) * 0.001))
      lastTimestamp = now
      activeElapsed += delta
      drawFrame(activeElapsed)
      rafId = window.requestAnimationFrame(renderLoop)
    }

    const syncLoop = () => {
      if (isInView && !isDocHidden && !reducedMotion) {
        if (!rafId) {
          lastTimestamp = performance.now()
          rafId = window.requestAnimationFrame(renderLoop)
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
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
      drawFrame(activeElapsed)
    }

    resize()
    window.addEventListener('resize', resize, { passive: true })

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInView = Boolean(entry?.isIntersecting)
        syncLoop()
      },
      { rootMargin: '120px' },
    )
    observer.observe(canvas)

    const onVisibilityChange = () => {
      isDocHidden = document.hidden
      syncLoop()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    syncLoop()
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('resize', resize)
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

export function HomePage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [currentYear] = useState(() => new Date().getFullYear())
  const [isScrolled, setIsScrolled] = useState(false)

  // Interactive Section 2 Console State
  const [showcaseRoleId, setShowcaseRoleId] = useState<WorkspaceRoleId>('admin')

  // Interactive Section 3 Bento State
  const [governanceRoleId, setGovernanceRoleId] = useState<BentoGovernanceRoleId>('admin')

  // Interactive Section 4 Telemetry State
  const [telemetryWindow, setTelemetryWindow] = useState<TelemetryWindowId>('14d')
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null)

  const reducedMotion = usePrefersReducedMotion()
  const progressBarRef = useRef<HTMLDivElement>(null)
  const { ref: telemetryChartRef, isShown: telemetryInView } = useScrollReveal<HTMLDivElement>(0.2)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-public-home', '')
    root.classList.remove('dark')
    root.style.colorScheme = 'light'

    return () => {
      root.removeAttribute('data-public-home')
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

  // Top 2px laser scroll progress & compact sticky navbar detection
  useEffect(() => {
    let rafId = 0

    const updateScroll = () => {
      rafId = 0
      const scrollY = window.scrollY
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const ratio = Math.min(1, Math.max(0, scrollY / maxScroll))
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio})`
      }
      setIsScrolled((prev) => {
        const next = scrollY > 24
        return prev === next ? prev : next
      })
    }

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll)
    }

    updateScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  const activeShowcase = WORKSPACE_SHOWCASE_ROLES.find((r) => r.id === showcaseRoleId) ?? WORKSPACE_SHOWCASE_ROLES[0]
  const activeGovernanceRole = BENTO_GOVERNANCE_ROLES[governanceRoleId]
  const activeTelemetry = TELEMETRY_WINDOWS[telemetryWindow]

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAFAFC] text-[#0F172A] selection:bg-indigo-500/15 selection:text-indigo-950">
      {/* Top 2px Minimal Laser Progress Hairline */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] bg-slate-200/70">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-indigo-600 via-violet-500 to-cyan-500 will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Floating White Capsule Pill Header */}
      <header className="sticky top-0 z-50 px-4 pt-3 sm:px-6">
        <nav
          aria-label="Main navigation"
          className={`mx-auto flex max-w-6xl items-center justify-between rounded-full border border-slate-200/80 bg-white/95 px-4 backdrop-blur-md transition-all duration-300 sm:px-5 ${
            isScrolled ? 'h-12 shadow-[0_8px_30px_rgba(15,23,42,0.08)]' : 'h-14 shadow-sm'
          }`}
        >
          <Link
            to="/"
            aria-label="TeamFlow home"
            className="inline-flex items-center gap-2 rounded-full text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[#0F172A] text-white">
              <Workflow size={14} strokeWidth={2.2} />
            </span>
            <span className="text-sm font-semibold tracking-tight">TeamFlow</span>
          </Link>

          <div className="hidden items-center gap-7 md:flex">
            <a href="#workspace-showcase" className="text-xs font-medium text-slate-600 transition hover:text-[#0F172A]">
              Workspace
            </a>
            <a href="#features" className="text-xs font-medium text-slate-600 transition hover:text-[#0F172A]">
              Features
            </a>
            <a href="#telemetry" className="text-xs font-medium text-slate-600 transition hover:text-[#0F172A]">
              Telemetry
            </a>
            <a href="#customers" className="text-xs font-medium text-slate-600 transition hover:text-[#0F172A]">
              Customers
            </a>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="hidden rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:text-[#0F172A] sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              Get started
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="grid h-8 w-8 place-items-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] md:hidden"
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="mx-auto mt-2 max-w-6xl rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-lg backdrop-blur-xl md:hidden">
            <div className="flex flex-col gap-1">
              {[
                ['Workspace', '#workspace-showcase'],
                ['Features', '#features'],
                ['Telemetry', '#telemetry'],
                ['Customers', '#customers'],
              ].map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                >
                  {label}
                </a>
              ))}
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
              >
                Sign in
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Section 1: Crisp Light Centered Editorial Hero + 3D Rotating Dotted Globe Canvas */}
      <main>
      <section className="relative isolate flex min-h-[580px] flex-col justify-center overflow-hidden px-5 py-20 sm:min-h-[650px] sm:px-8 sm:py-28 lg:px-10">
        <HeroGlobeCanvas reducedMotion={reducedMotion} />

        {/* Soft center white halo behind H1/subtitle for crisp typography contrast over the 3D globe */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle,rgba(255,255,255,0.88)_0%,rgba(255,255,255,0.45)_55%,transparent_100%)]"
        />

        <div className="teamflow-hero-stagger relative z-10 mx-auto max-w-4xl text-center will-change-transform">
          <h1 className="mx-auto max-w-3xl bg-gradient-to-b from-[#0F172A] via-[#0F172A] to-slate-600 bg-clip-text text-4xl font-semibold leading-[1.06] tracking-[-0.045em] text-transparent sm:text-6xl lg:text-[4.15rem]">
            Role-based project management
            <br />
            built for focused teams.
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
            Organize projects, assign or claim tasks by role, track calendars and team workload, collaborate in real-time chat, and query a role-scoped AI assistant.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/register"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-5 py-2 text-xs font-semibold text-[#0F172A] shadow-xs backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50"
            >
              Get started
            </Link>
            <a
              href="#workspace-showcase"
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-slate-900/15 transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800"
            >
              Explore live roles
              <ArrowRight size={13} />
            </a>
          </div>
        </div>
      </section>

      {/* Section 2: Full-Width Framed Interactive Workspace Showcase */}
      <section id="workspace-showcase" className="scroll-mt-20 border-t border-slate-200/80 bg-white px-5 py-24 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <ScrollReveal className="grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr]">
                    <h2 className="bg-gradient-to-b from-[#0F172A] to-slate-600 bg-clip-text text-3xl font-semibold leading-[1.12] tracking-[-0.04em] text-transparent sm:text-4xl lg:text-[2.65rem]">
              Clear permissions.
              <br />
              Every role sees what it needs.
            </h2>
            <p className="text-sm leading-6 text-slate-600 lg:pb-1">
              Admins configure built-in and custom roles, Project Managers coordinate tasks and workload, and Developers claim and ship work. Switch roles below to preview access.
            </p>
          </ScrollReveal>

          {/* Authentic Light Workspace Frame with Permanent Dark Obsidian Sidebar */}
          <ScrollReveal delayMs={90} className="mt-10">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.12)]">
              {/* Top Interactive Role Switcher Bar */}
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 bg-slate-50/90 px-4 py-3 text-slate-700 sm:flex-row sm:items-center sm:px-6">
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold text-slate-900">Interactive Workspace Preview</span>
                  <span className="hidden font-mono text-[10.5px] text-slate-500 sm:inline">
                    · {activeShowcase.scopeTag}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Preview workspace role visibility"
                  className="inline-flex self-start rounded-full border border-slate-200/90 bg-slate-200/60 p-1 sm:self-auto"
                >
                  {WORKSPACE_SHOWCASE_ROLES.map((role) => {
                    const isSelected = role.id === showcaseRoleId
                    return (
                      <button
                        key={role.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setShowcaseRoleId(role.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                          isSelected
                            ? 'bg-[#0F172A] text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                        }`}
                      >
                        {role.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid lg:grid-cols-[228px_1fr]">
                {/* Permanently Dark Obsidian Architectural Sidebar (#070709) */}
                <aside className="hidden flex-col justify-between border-r border-white/[0.08] bg-[#070709] p-3.5 text-slate-300 lg:flex">
                  <div>
                    <div className="flex items-center justify-between px-1.5 py-0.5">
                      <div className="flex items-center gap-2">
                        <span className="grid h-7 w-7 place-items-center rounded-lg border border-white/[0.12] bg-white/[0.06] text-indigo-300">
                          <Workflow size={13} strokeWidth={2.2} />
                        </span>
                        <span className="text-sm font-semibold tracking-tight text-[#F8FAFC]">TeamFlow</span>
                      </div>
                      <span className="rounded border border-white/[0.08] bg-[#0A0A0D] px-1.5 py-0.5 font-mono text-[9px] text-[#94A3B8]">
                        ⌘K
                      </span>
                    </div>

                    <div className="mt-4 space-y-4">
                      {activeShowcase.sidebarSections.map((section) => {
                        const iconMap: Record<string, typeof LayoutDashboard> = {
                          overview: LayoutDashboard,
                          projects: BriefcaseBusiness,
                          tasks: CheckSquare,
                          chat: MessageCircle,
                          calendar: CalendarDays,
                          assistant: BrainCircuit,
                          workload: BarChart3,
                          users: Users,
                          roles: ShieldCheck,
                        }
                        return (
                          <div key={section.heading}>
                            <p className="mb-1 px-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                              {section.heading}
                            </p>
                            <ul className="space-y-0.5 text-[11.5px]">
                              {section.items.map((item) => {
                                const ItemIcon = iconMap[item.key] ?? LayoutDashboard
                                const isActive = item.key === 'overview'
                                return (
                                  <li
                                    key={item.key}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 font-medium transition ${
                                      isActive
                                        ? 'border-white/[0.12] bg-white/[0.07] text-[#F8FAFC] shadow-[0_0_20px_-8px_rgba(99,102,241,0.65)]'
                                        : 'border-transparent text-[#94A3B8]'
                                    }`}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <ItemIcon
                                        size={12}
                                        className={isActive ? 'text-indigo-300' : 'text-slate-500'}
                                      />
                                      <span className="truncate">{item.label}</span>
                                    </span>
                                    {isActive && <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />}
                                  </li>
                                )
                              })}
                            </ul>
                          </div>
                        )
                      })}

                      {/* Active Projects Quick-Jump List */}
                      <div>
                        <p className="mb-1 flex items-center gap-1 px-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          <Star size={9} className="text-amber-400/80" />
                          Active Projects
                        </p>
                        <ul className="space-y-0.5 text-[11px] text-[#94A3B8]">
                          {activeShowcase.favorites.map((fav) => (
                            <li key={fav.name} className="flex items-center gap-2 rounded-lg px-2 py-1">
                              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${fav.dotClass}`} />
                              <span className="truncate">{fav.name}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Logged-In Profile Footer */}
                  <div className="mt-5 border-t border-white/[0.08] pt-3">
                    <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#0A0A0D] p-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-indigo-400/30 bg-indigo-500/15 text-[10px] font-bold text-indigo-200">
                        {activeShowcase.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] font-semibold text-[#F8FAFC]">{activeShowcase.memberName}</p>
                        <p className="truncate text-[10px] text-[#94A3B8]">{activeShowcase.roleBadge}</p>
                      </div>
                    </div>
                  </div>
                </aside>

                {/* Crisp Light Mode Dashboard Preview Content Area */}
                <div className="bg-[#F8FAFC] text-slate-900">
                  {/* Light Top Mini-Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white/95 px-4 py-2.5 sm:px-5">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="text-slate-400">Workspace</span>
                      <span className="text-slate-300">/</span>
                      <span className="font-semibold text-slate-900">Overview</span>
                    </div>

                    <div className="hidden items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-100 px-2.5 py-1 text-[10.5px] text-slate-600 sm:flex">
                      <Search size={11} className="text-slate-400" />
                      <span>Search projects, tasks...</span>
                      <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[9px] text-slate-500">
                        ⌘K
                      </kbd>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        AI Guardrail: Enforced
                      </span>
                      {activeShowcase.showNewProject && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-[10.5px] font-semibold text-white shadow-2xs">
                          <Plus size={11} strokeWidth={2.5} />
                          New project
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4 p-4 sm:p-5">
                    {/* Dashboard Greeting Header */}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                          Good morning, {activeShowcase.firstName}
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200/90 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          <ShieldCheck size={10} />
                          {activeShowcase.roleBadge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{activeShowcase.greeting}</p>
                    </div>

                    {/* 6-Column Crisp White KPI Telemetry Strip */}
                    <div className="grid grid-cols-2 divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm sm:grid-cols-3 sm:divide-x xl:grid-cols-6 xl:divide-y-0">
                      {activeShowcase.kpis.map((kpi) => (
                        <div key={kpi.title} className="p-3">
                          <p className="truncate text-[10px] font-medium text-slate-500">{kpi.title}</p>
                          <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{kpi.value}</p>
                          <div className="mt-2 flex items-center justify-between gap-1 border-t border-slate-100 pt-1.5 text-[9.5px]">
                            <span className="truncate text-slate-500">{kpi.note}</span>
                            <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${kpi.trendClass}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${kpi.dotClass}`} />
                              {kpi.trend}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Clean White Project & Sprint Timeline Panel */}
                    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm">
                      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <CalendarClock size={13} className="text-indigo-600" />
                          <span className="text-xs font-semibold text-slate-900">Project &amp; Sprint Timeline</span>
                        </div>
                        <span className="font-mono text-[9.5px] font-medium text-slate-500">
                          {activeShowcase.projects.length} tracks
                        </span>
                      </div>

                      <div className="p-3.5">
                        <div className="grid grid-cols-4 border-b border-slate-100 pb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          {SHOWCASE_SPRINT_COLUMNS.map((col) => (
                            <div key={col} className="pl-1.5">
                              {col}
                            </div>
                          ))}
                        </div>

                        <div className="relative mt-3 space-y-3.5">
                          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-4">
                            {SHOWCASE_SPRINT_COLUMNS.map((col, idx) => (
                              <div
                                key={col}
                                className={idx === 0 ? '' : 'border-l border-dashed border-slate-200/80'}
                              />
                            ))}
                          </div>

                          {activeShowcase.projects.map((project) => {
                            const isEmerald = project.accent === 'emerald'
                            return (
                              <div key={project.name} className="relative z-10">
                                <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span
                                      className={`h-2 w-2 rounded-[2px] ${
                                        isEmerald ? 'bg-emerald-500' : 'bg-indigo-500'
                                      }`}
                                    />
                                    <span className="truncate font-semibold text-slate-900">{project.name}</span>
                                    <span className="hidden font-mono text-[9.5px] text-slate-500 sm:inline">
                                      {project.doneLabel}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="hidden -space-x-1 sm:flex">
                                      {project.members.map((m) => (
                                        <span
                                          key={m}
                                          className="grid h-4 w-4 place-items-center rounded-full border border-white bg-indigo-100 text-[7.5px] font-bold text-indigo-800"
                                        >
                                          {m}
                                        </span>
                                      ))}
                                    </span>
                                    <span className="font-mono text-[10px] font-semibold text-slate-900">
                                      {project.percent}%
                                    </span>
                                  </div>
                                </div>

                                <div className="relative overflow-hidden rounded-lg border border-slate-200/70 bg-slate-50/90 px-2.5 py-2">
                                  <div
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute inset-y-0 left-0 border-r bg-gradient-to-r transition-all duration-500 ${
                                      isEmerald
                                        ? 'border-emerald-400/50 from-emerald-500/15 to-emerald-400/25'
                                        : 'border-indigo-400/50 from-indigo-500/15 to-sky-400/25'
                                    }`}
                                    style={{ width: `${project.percent}%` }}
                                  />
                                  <div className="relative z-10 grid grid-cols-4 gap-1.5">
                                    {SHOWCASE_MILESTONES.map((stage, sIdx) => {
                                      const reached = sIdx <= project.stageIndex
                                      return (
                                        <div key={stage} className="flex items-center gap-1.5 pl-1">
                                          <span
                                            className={`h-2 w-2 shrink-0 rotate-45 rounded-[1px] border ${
                                              reached
                                                ? isEmerald
                                                  ? 'border-emerald-600 bg-emerald-500'
                                                  : 'border-indigo-600 bg-indigo-500'
                                                : 'border-slate-300 bg-white'
                                            }`}
                                          />
                                          <span
                                            className={`truncate font-mono text-[9px] font-medium ${
                                              reached ? 'text-slate-700' : 'text-slate-400'
                                            }`}
                                          >
                                            {stage}
                                          </span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Split: White Elevated Activity & AI Context Cards */}
                    <div className="grid gap-3.5 xl:grid-cols-[1.1fr_0.9fr]">
                      <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{activeShowcase.feedTitle}</span>
                          {activeShowcase.isLiveFeed && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[9px] font-semibold text-emerald-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              LIVE
                            </span>
                          )}
                        </div>
                        <div className="space-y-2">
                          {activeShowcase.feedItems.map((item) => (
                            <div
                              key={item.title}
                              className="flex items-center gap-2.5 rounded-lg border border-slate-200/70 bg-slate-50/70 px-2.5 py-2"
                            >
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-[9px] font-bold text-indigo-700">
                                {item.isUrgent ? <Clock3 size={11} /> : item.initials}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate text-[11px] font-semibold text-slate-900">{item.title}</p>
                                  <span className="shrink-0 font-mono text-[9.5px] text-slate-400">{item.timeOrDue}</span>
                                </div>
                                <p className="truncate text-[9.5px] text-slate-500">{item.meta}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
                        <div>
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                              <Sparkles size={12} className="text-indigo-600" />
                              {activeShowcase.aiContextText}
                            </span>
                            <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-700">
                              RLS ON
                            </span>
                          </div>
                          <div className="mt-2.5 space-y-1.5 text-[10.5px]">
                            <p className="flex items-start gap-1.5 text-slate-700">
                              <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-600" />
                              <span>{activeShowcase.aiAllowedLine}</span>
                            </p>
                            <p className="flex items-start gap-1.5 text-slate-500">
                              <LockKeyhole size={12} className="mt-0.5 shrink-0 text-rose-500" />
                              <span>{activeShowcase.aiMaskedLine}</span>
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* 3 Clean Horizontal Feature Pillars Beneath Frame */}
          <div className="mt-10 grid gap-6 border-t border-slate-200/80 pt-8 md:grid-cols-3">
            {SHOWCASE_PILLARS.map(({ icon: PillarIcon, title, description }, index) => (
              <ScrollReveal key={title} delayMs={index * 80}>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                    <PillarIcon size={15} className="text-indigo-600" />
                    <span>{title}</span>
                  </div>
                  <p className="text-xs leading-5 text-slate-600">{description}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Airy Minimalist Light-Mode 3D Editorial Bento Grid */}
      <section
        id="features"
        className="relative isolate scroll-mt-20 border-t border-slate-200/80 bg-white px-5 py-24 text-[#0F172A] sm:px-8 lg:px-10"
      >
        <div className="mx-auto max-w-6xl">
          <ScrollReveal className="grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <h2 className="bg-gradient-to-b from-[#0F172A] to-slate-600 bg-clip-text text-3xl font-semibold leading-[1.12] tracking-[-0.04em] text-transparent sm:text-4xl lg:text-[2.65rem]">
              Everything your team needs,
              <br />
              governed in one place.
            </h2>
            <p className="text-sm leading-6 text-slate-500 lg:pb-1">
              Built to centralize workspaces, enforce granular RBAC policies, and connect every teammate with role-aware AI.
            </p>
          </ScrollReveal>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Card 1 (Top-Left, md:col-span-7) — CENTRALIZE */}
            <SpotlightTiltDarkCard
              delayMs={0}
              className="md:col-span-7"
              spotlightTheme="light"
              spotlightRoundedClass="rounded-3xl"
              cardClassName="rounded-3xl border-slate-200/70 bg-[#F7F8FA] p-8 hover:border-slate-300/80 hover:bg-[#F3F4F8] hover:shadow-[0_24px_60px_-20px_rgba(15,23,42,0.08)] md:p-10"
            >
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  CENTRALIZE
                </p>
                <h3 className="mb-6 text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                  A single source of truth for your team
                </h3>
              </div>

              {/* Center Floating 3D UI Stage */}
              <div className="my-2 flex min-h-[195px] flex-col items-center justify-center gap-3.5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:[transform:translateZ(18px)] motion-reduce:group-hover:transform-none">
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <span className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                      <BriefcaseBusiness size={13} />
                    </span>
                    Projects · 12 active
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                      <CheckSquare size={13} />
                    </span>
                    Tasks · 48 tracked
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-amber-50 text-amber-600">
                      <ShieldCheck size={13} />
                    </span>
                    Team Roles · 3 scopes
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:translate-x-2">
                  <span className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-sky-50 text-sky-600">
                      <FileText size={13} />
                    </span>
                    Sprint Docs · Synced
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-rose-50 text-rose-600">
                      <Activity size={13} />
                    </span>
                    Audit Logs · Live
                  </span>
                </div>

                <Link
                  to="/register"
                  className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-[0_14px_30px_-8px_rgba(15,23,42,0.45)] transition-all duration-300 group-hover:-translate-y-1 group-hover:[transform:translateZ(26px)] hover:bg-slate-800 motion-reduce:group-hover:transform-none"
                >
                  <Plus size={13} strokeWidth={2.5} />
                  Sync Workspace
                </Link>
              </div>

              <p className="mt-6 text-sm leading-relaxed text-slate-500">
                Bring all your projects, tasks, and permissions together in one place. No more hunting around for updates across disconnected tools.
              </p>
            </SpotlightTiltDarkCard>

            {/* Card 2 (Top-Right, md:col-span-5) — GOVERNANCE */}
            <SpotlightTiltDarkCard
              delayMs={80}
              className="md:col-span-5"
              spotlightTheme="light"
              spotlightRoundedClass="rounded-3xl"
              cardClassName="rounded-3xl border-slate-200/70 bg-[#F7F8FA] p-8 hover:border-slate-300/80 hover:bg-[#F3F4F8] hover:shadow-[0_24px_60px_-20px_rgba(15,23,42,0.08)] md:p-10"
            >
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  GOVERNANCE
                </p>
                <h3 className="mb-6 text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                  Built to fit every role on your team
                </h3>
              </div>

              {/* Center Floating 3D Member & Role Profile Card */}
              <div className="my-2 flex min-h-[195px] flex-col items-center justify-center gap-3.5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:[transform:translateZ(18px)] motion-reduce:group-hover:transform-none">
                <div className="w-full max-w-[290px] rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)] transition-all duration-300">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-indigo-200/80 bg-indigo-50 text-xs font-bold text-indigo-700">
                        {activeGovernanceRole.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">{activeGovernanceRole.name}</p>
                        <p className="truncate text-[10.5px] text-slate-500">{activeGovernanceRole.roleTitle}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeGovernanceRole.badgeClass}`}
                    >
                      {activeGovernanceRole.shortLabel}
                    </span>
                  </div>

                  <p className="mt-3 text-[11px] leading-4 text-slate-500">
                    {activeGovernanceRole.permissionsSummary}
                  </p>

                  <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                    {activeGovernanceRole.pills.map((pill) => (
                      <span
                        key={pill}
                        className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700"
                      >
                        {pill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Flanking Interactive Role Switcher Dots/Pills */}
                <div
                  role="tablist"
                  aria-label="Inspect role profile card"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2 py-1 shadow-xs"
                >
                  {(['admin', 'manager', 'developer'] as BentoGovernanceRoleId[]).map((roleKey) => {
                    const roleOption = BENTO_GOVERNANCE_ROLES[roleKey]
                    const selected = governanceRoleId === roleKey
                    return (
                      <button
                        key={roleKey}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setGovernanceRoleId(roleKey)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition ${
                          selected ? 'bg-[#0F172A] text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${roleOption.dotClass}`} />
                        {roleOption.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>

              <p className="mt-6 text-sm leading-relaxed text-slate-500">
                Configure custom roles and granular access levels so every teammate sees exactly what they need—and nothing they shouldn&apos;t.
              </p>
            </SpotlightTiltDarkCard>

            {/* Card 3 (Bottom-Left, md:col-span-5) — COLLABORATE */}
            <SpotlightTiltDarkCard
              delayMs={140}
              className="md:col-span-5"
              spotlightTheme="light"
              spotlightRoundedClass="rounded-3xl"
              cardClassName="rounded-3xl border-slate-200/70 bg-[#F7F8FA] p-8 hover:border-slate-300/80 hover:bg-[#F3F4F8] hover:shadow-[0_24px_60px_-20px_rgba(15,23,42,0.08)] md:p-10"
            >
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  COLLABORATE
                </p>
                <h3 className="mb-6 text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                  Collaborate with teammates and role-aware AI
                </h3>
              </div>

              {/* Center Floating 3D Chat & AI Mention Stage */}
              <div className="relative my-2 flex min-h-[195px] flex-col items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:[transform:translateZ(18px)] motion-reduce:group-hover:transform-none">
                <div className="relative w-full max-w-[310px] rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]">
                  {/* Floating Reaction / Guardrail Shield Badge */}
                  <span className="teamflow-float absolute -right-2 -top-3.5 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 shadow-sm transition-transform duration-500 group-hover:-translate-y-1 group-hover:[transform:translateZ(26px)] motion-reduce:group-hover:transform-none">
                    <ShieldCheck size={11} className="text-emerald-600" />
                    RBAC Scoped
                  </span>

                  <div className="flex items-start gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-indigo-200 bg-indigo-50 text-[10px] font-bold text-indigo-700">
                      AN
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-slate-900">Aniket Nayka</p>
                        <span className="text-[10px] text-slate-400">Just now</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        <span className="mr-1 inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                          <Sparkles size={10} />
                          @TeamFlow AI
                        </span>
                        Summarize sprint blockers for our pod
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2 text-[10.5px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Filtered to Engineering Pod tasks only
                    </span>
                    <Sparkles size={11} className="shrink-0 text-indigo-500" />
                  </div>
                </div>
              </div>

              <p className="mt-6 text-sm leading-relaxed text-slate-500">
                Discuss tasks in real time and ask your AI assistant for instant summaries—automatically filtered by your workspace role.
              </p>
            </SpotlightTiltDarkCard>

            {/* Card 4 (Bottom-Right, md:col-span-7) — CONNECTED (Hub-and-Spoke Layout) */}
            <SpotlightTiltDarkCard
              delayMs={200}
              className="md:col-span-7"
              spotlightTheme="light"
              spotlightRoundedClass="rounded-3xl"
              cardClassName="rounded-3xl border-slate-200/70 bg-[#F7F8FA] p-8 hover:border-slate-300/80 hover:bg-[#F3F4F8] hover:shadow-[0_24px_60px_-20px_rgba(15,23,42,0.08)] md:p-10"
            >
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  CONNECTED
                </p>
                <h3 className="mb-6 text-xl font-semibold tracking-tight text-slate-900 md:text-2xl">
                  Integrated with the workflow you already run
                </h3>
              </div>

              {/* Center 3D Hub-and-Spoke Floating Module Stage */}
              <div className="relative my-2 flex min-h-[195px] items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:[transform:translateZ(18px)] motion-reduce:group-hover:transform-none">
                {/* Faint Dotted Hub Connector Lines */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 460 170"
                  className="pointer-events-none absolute inset-0 hidden h-full w-full sm:block"
                >
                  <line x1="230" y1="85" x2="72" y2="42" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="230" y1="85" x2="88" y2="132" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="230" y1="85" x2="178" y2="28" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="230" y1="85" x2="388" y2="42" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="230" y1="85" x2="372" y2="132" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <line x1="230" y1="85" x2="282" y2="28" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                </svg>

                <div className="relative z-10 flex w-full max-w-[440px] flex-wrap items-center justify-center gap-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
                  {/* Left Cluster of 3 White Module Tiles */}
                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:grid sm:grid-cols-2 sm:gap-3">
                    <div className="teamflow-float flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)] sm:-translate-y-2">
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                        <BriefcaseBusiness size={14} />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-700">Projects</span>
                    </div>
                    <div
                      className="teamflow-float flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)] sm:translate-y-2"
                      style={{ animationDelay: '0.8s' }}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-sky-50 text-sky-600">
                        <CalendarDays size={14} />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-700">Calendar</span>
                    </div>
                    <div
                      className="teamflow-float col-span-2 mx-auto flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]"
                      style={{ animationDelay: '1.6s' }}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                        <ShieldCheck size={14} />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-700">AI Guardrails</span>
                    </div>
                  </div>

                  {/* Center TeamFlow Emblem */}
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#0F172A] text-white shadow-[0_20px_40px_-10px_rgba(15,23,42,0.45)] transition-transform duration-500 group-hover:[transform:translateZ(26px)] motion-reduce:group-hover:transform-none">
                    <Workflow size={26} strokeWidth={2} />
                  </div>

                  {/* Right Cluster of 3 White Module Tiles */}
                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:grid sm:grid-cols-2 sm:gap-3">
                    <div
                      className="teamflow-float flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)] sm:translate-y-2"
                      style={{ animationDelay: '0.4s' }}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-50 text-amber-600">
                        <BarChart3 size={14} />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-700">Team Workload</span>
                    </div>
                    <div
                      className="teamflow-float flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)] sm:-translate-y-2"
                      style={{ animationDelay: '1.2s' }}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-rose-50 text-rose-600">
                        <Activity size={14} />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-700">Security Audit</span>
                    </div>
                    <div
                      className="teamflow-float col-span-2 mx-auto flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.08)]"
                      style={{ animationDelay: '2s' }}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-xl bg-violet-50 text-violet-600">
                        <MessageCircle size={14} />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-700">Live Chat</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-6 text-sm leading-relaxed text-slate-500">
                Connect tasks, schedules, workload analytics, and RBAC guardrails into one seamless workspace engine.
              </p>
            </SpotlightTiltDarkCard>
          </div>
        </div>
      </section>

      {/* Section 4: Full-Width Analytics & Workload Telemetry Frame */}
      <section id="telemetry" className="scroll-mt-20 border-t border-slate-200/80 bg-white px-5 py-24 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <ScrollReveal className="grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <h2 className="bg-gradient-to-b from-[#0F172A] to-slate-600 bg-clip-text text-3xl font-semibold leading-[1.12] tracking-[-0.04em] text-transparent sm:text-4xl lg:text-[2.65rem]">
              Track team velocity
              <br />
              in real time.
            </h2>
            <p className="text-sm leading-6 text-slate-600 lg:pb-1">
              Understand where engineering cycles go, how quickly sprints settle, and how role guardrails protect restricted workspace context.
            </p>
          </ScrollReveal>

          <ScrollReveal delayMs={90} className="mt-10">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)]">
              <div className="grid lg:grid-cols-[200px_1fr]">
                {/* Console Sidebar */}
                <aside className="hidden border-r border-slate-200/80 bg-slate-50/90 p-4 lg:block">
                  <div className="flex items-center gap-2 border-b border-slate-200/80 pb-3 text-xs font-semibold text-[#0F172A]">
                    <span className="grid h-5 w-5 place-items-center rounded bg-[#0F172A] text-white">
                      <Activity size={11} />
                    </span>
                    Telemetry
                  </div>
                  <ul className="mt-4 space-y-1 text-xs">
                    {['Velocity Overview', 'Active Roles', 'Guardrail Metrics', 'Audit Stream'].map((item, idx) => (
                      <li
                        key={item}
                        className={`rounded-lg px-2.5 py-2 font-medium ${
                          idx === 0 ? 'bg-white text-[#0F172A] shadow-2xs ring-1 ring-slate-200/80' : 'text-slate-500'
                        }`}
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </aside>

                {/* Console Body */}
                <div className="p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                    <span className="text-xs font-semibold text-[#0F172A]">Workspace Execution &amp; RBAC Insights</span>
                    <div role="tablist" aria-label="Telemetry window" className="inline-flex rounded-full border border-slate-200/90 bg-slate-100/80 p-1">
                      {(['14d', '30d', '90d'] as TelemetryWindowId[]).map((win) => {
                        const active = telemetryWindow === win
                        return (
                          <button
                            key={win}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setTelemetryWindow(win)}
                            className={`rounded-full px-3 py-1 text-[10.5px] font-semibold transition ${
                              active ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-500 hover:text-[#0F172A]'
                            }`}
                          >
                            {TELEMETRY_WINDOWS[win].label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Top 3 KPI Counters */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {activeTelemetry.kpis.map((kpi) => (
                      <div key={kpi.label} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                        <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
                        <div className="mt-2 flex items-baseline justify-between gap-2">
                          <span className="text-2xl font-bold tracking-tight tabular-nums text-[#0F172A]">{kpi.value}</span>
                          <span className="font-mono text-[10.5px] font-semibold text-indigo-600">{kpi.delta}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Chart + Role Breakdown Table */}
                  <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                    {/* Multi-Bar Velocity Chart */}
                    <div ref={telemetryChartRef} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-600">Sprint Velocity</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {hoveredBarIdx !== null
                            ? `Sprint ${hoveredBarIdx + 1}: ${activeTelemetry.bars[hoveredBarIdx]} pts`
                            : 'Hover bars to inspect'}
                        </span>
                      </div>

                      <div className="mt-5 flex h-44 items-end gap-1.5 sm:gap-2">
                        {activeTelemetry.bars.map((heightPct, idx) => (
                          <button
                            key={idx}
                            type="button"
                            aria-label={`Sprint interval ${idx + 1}: ${heightPct}%`}
                            onMouseEnter={() => setHoveredBarIdx(idx)}
                            onMouseLeave={() => setHoveredBarIdx(null)}
                            className="group relative flex h-full flex-1 flex-col justify-end overflow-hidden rounded-t-sm bg-slate-200/60"
                          >
                            <div
                              className="w-full rounded-t-sm bg-gradient-to-t from-indigo-600 via-indigo-500 to-sky-400 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:brightness-110"
                              style={{
                                height: telemetryInView ? `${heightPct}%` : '0%',
                                transitionDelay: `${idx * 25}ms`,
                              }}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Role Breakdown Table */}
                    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
                      <div className="border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-[#0F172A]">
                        Role Breakdown
                      </div>
                      <div className="grid grid-cols-[1.4fr_0.6fr_0.7fr_0.6fr] border-b border-slate-100 px-4 py-2 font-mono text-[10px] text-slate-400">
                        <span>Role</span>
                        <span className="text-right">Users</span>
                        <span className="text-right">Tasks</span>
                        <span className="text-right">Blocks</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {activeTelemetry.breakdown.map((row) => (
                          <div
                            key={row.role}
                            className="grid grid-cols-[1.4fr_0.6fr_0.7fr_0.6fr] items-center px-4 py-2.5 text-xs"
                          >
                            <span className="font-medium text-[#0F172A]">{row.role}</span>
                            <span className="text-right font-mono tabular-nums text-slate-500">{row.members}</span>
                            <span className="text-right font-mono tabular-nums text-[#0F172A]">{row.completed}</span>
                            <span className="text-right font-mono tabular-nums font-semibold text-indigo-600">{row.blocks}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Section 5: Light Background + Dark Obsidian Testimonial Cards */}
      <section
        id="customers"
        className="relative isolate scroll-mt-20 overflow-hidden border-t border-slate-200/80 bg-[#FAFAFA] px-5 py-24 text-[#0F172A] sm:px-8 lg:px-10"
      >
        {/* Subtle Ambient Glow on Light Canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_62%_48%_at_50%_52%,rgba(99,102,241,0.06),transparent_72%)]"
        />

        <div className="mx-auto max-w-6xl">
          <ScrollReveal className="grid items-end gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <h2 className="text-3xl leading-[1.12] tracking-[-0.04em] sm:text-4xl lg:text-[2.65rem]">
              <span className="font-semibold text-[#0F172A]">Teams moving faster</span>
              <br />
              <span className="font-medium text-slate-400">with governed AI.</span>
            </h2>
            <p className="text-sm leading-6 text-slate-500 lg:pb-1">
              Engineering leaders rely on TeamFlow to isolate sprint context cleanly while giving every teammate autonomous speed.
            </p>
          </ScrollReveal>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {TESTIMONIALS.map((item, idx) => (
              <SpotlightTiltDarkCard
                key={item.author}
                delayMs={idx * 90}
                spotlightTheme="light"
                spotlightRoundedClass="rounded-3xl"
                cardClassName="rounded-3xl border-slate-200/80 bg-white p-8 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.06)] hover:border-indigo-200/80 hover:shadow-[0_24px_50px_-12px_rgba(79,70,229,0.1)] md:p-10"
              >
                {/* Subtle Top Hairline Accent */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/40 to-transparent"
                />

                <div className="flex h-full flex-col items-center justify-between text-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:[transform:translateZ(14px)] motion-reduce:group-hover:transform-none">
                  {/* Top Pod Pill */}
                  <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-100/90 px-3.5 py-1.5 text-xs font-medium text-slate-700">
                    {item.podKind === 'infra' ? (
                      <ShieldCheck size={13} className="text-indigo-600" />
                    ) : (
                      <Activity size={13} className="text-indigo-600" />
                    )}
                    <span>{item.brand}</span>
                  </span>

                  {/* Centered Quote */}
                  <p className="my-6 max-w-md text-base leading-relaxed text-slate-700 md:text-[17px]">
                    {item.quote}
                  </p>

                  {/* Centered Author Lockup */}
                  <div className="inline-flex items-center gap-3 pt-1 text-left">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-indigo-200/80 bg-indigo-50 text-xs font-semibold text-indigo-700">
                      {item.initials}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{item.author}</p>
                      <p className="text-[11px] text-slate-500">{item.role}</p>
                    </div>
                  </div>
                </div>
              </SpotlightTiltDarkCard>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6: 3D Light Particle/Beam Final CTA */}
      <section className="relative isolate overflow-hidden border-t border-slate-200/80 bg-[#FAFAFC] px-5 py-28 sm:px-8 lg:px-10">
        <BottomBeamCanvas reducedMotion={reducedMotion} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_60%_at_50%_50%,rgba(99,102,241,0.07),transparent_70%)]"
        />

        <ScrollReveal className="relative z-10 mx-auto max-w-3xl text-center">
          <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0F172A] shadow-sm">
            <KeyRound size={17} />
          </span>

          <h2 className="mt-5 bg-gradient-to-b from-[#0F172A] via-[#0F172A] to-slate-600 bg-clip-text text-3xl font-semibold leading-[1.1] tracking-[-0.04em] text-transparent sm:text-5xl">
            Stop guessing who sees what.
            <br />
            Manage projects with clarity.
          </h2>

          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-600">
            Sign in to manage projects, assign or claim tasks, monitor team workload, chat with teammates, and use the role-scoped AI assistant.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/register"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-[#0F172A] shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
            >
              Get started
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800"
            >
              Sign in <ArrowUpRight size={13} />
            </Link>
          </div>
        </ScrollReveal>
      </section>
      </main>

      {/* Light 5-Column Enterprise Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
          <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12">
            {/* Column 1: Brand */}
            <div className="lg:col-span-4">
              <Link to="/" aria-label="TeamFlow home" className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#0F172A] text-white">
                  <Workflow size={14} />
                </span>
                TeamFlow
              </Link>
              <p className="mt-3 max-w-xs text-xs leading-5 text-slate-600">
                Role-based workspace governance, real-time sprints, and zero-leakage AI built for modern engineering teams.
              </p>
              <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                All workspace services operational
              </p>
            </div>

            {/* Columns 2–5 */}
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading} className="lg:col-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0F172A]">{col.heading}</p>
                <ul className="mt-3.5 space-y-2.5">
                  {col.links.map((item) => (
                    <li key={item.label}>
                      {item.isRoute ? (
                        <Link to={item.href} className="text-xs text-slate-600 transition hover:text-[#0F172A]">
                          {item.label}
                        </Link>
                      ) : (
                        <a href={item.href} className="text-xs text-slate-600 transition hover:text-[#0F172A]">
                          {item.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 py-6 text-xs text-slate-500 sm:flex-row">
            <p>© {currentYear} TeamFlow. All rights reserved.</p>
            <span>AI-Powered RBAC &amp; Project Governance</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
