import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import {
  Activity,
  BrainCircuit,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  FileText,
  FolderKanban,
  Gauge,
  ListTodo,
  LoaderCircle,
  LockKeyhole,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { Button, ErrorBanner, inputClass, Loading, Modal } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import {
  evaluatePromptGuardrail,
  getAiRolePolicySummary,
  resolveAiRoleScope,
  scopeAiWorkspaceSnapshot,
  type AiRoleScope,
  type AiWorkspaceSnapshot,
  type GuardrailInterceptionResult,
} from '../lib/aiGuardrails'
import { isAiResponseGuardrailRefusal, logSecurityAuditEvent } from '../lib/securityAudit'
import { supabase } from '../lib/supabase'
import {
  askAssistant,
  AssistantRequestError,
  deleteAssistantConversation,
  listAssistantConversations,
  listAssistantMessages,
  type AssistantConversation,
  type AssistantMessage,
  type AssistantMode,
} from '../services/aiAssistantService'
import type { CustomPermission, Profile, Project, Task } from '../types'

interface StarterCardConfig {
  title: string
  description: string
  prompt: string
  mode: AssistantMode
  icon: typeof Clock3
  iconTone: string
}

type FeedEntry =
  | { kind: 'message'; message: AssistantMessage }
  | { kind: 'blocked'; id: string; created_at: string; guardrail: GuardrailInterceptionResult; roleLabel: string }

const modes: { id: AssistantMode; label: string }[] = [
  { id: 'chat', label: 'Ask anything' },
  { id: 'task_assist', label: 'Plan work' },
  { id: 'risk', label: 'Find risks' },
  { id: 'report', label: 'Progress report' },
]

function getStarterCardsForScope(scope: AiRoleScope): StarterCardConfig[] {
  if (scope === 'admin') {
    return [
      {
        title: 'Audit workspace permissions & workload',
        description: 'Inspect org-wide role distribution, active tasks, and team load.',
        prompt: 'Audit our workspace role permissions distribution and summarize current team workload across projects.',
        mode: 'risk',
        icon: ShieldCheck,
        iconTone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
      },
      {
        title: 'Summarize overdue deliverables',
        description: 'Review late deliverables, owners, and immediate blockers org-wide.',
        prompt: 'Summarize overdue tasks, their assignees, and the most urgent blockers right now.',
        mode: 'report',
        icon: Clock3,
        iconTone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
      },
      {
        title: 'Spot cross-project risks',
        description: 'Highlight overloaded members and approaching project deadlines.',
        prompt: 'Analyze current team workload across all projects and highlight any overloaded members or delivery risks.',
        mode: 'risk',
        icon: Users,
        iconTone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
      },
      {
        title: 'Draft executive status update',
        description: 'Generate a leadership brief grounded in live workspace activity.',
        prompt: 'Draft a concise weekly executive update covering completed milestones, active work, and key risks.',
        mode: 'report',
        icon: FileText,
        iconTone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
      },
    ]
  }

  if (scope === 'project_manager') {
    return [
      {
        title: 'Analyze sprint bottlenecks',
        description: 'Identify blocked tasks, review queues, and at-risk deadlines in your projects.',
        prompt: 'Analyze sprint bottlenecks across my managed projects and highlight any overdue or blocked tasks.',
        mode: 'risk',
        icon: Activity,
        iconTone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
      },
      {
        title: 'Review project team bandwidth',
        description: 'Balance task assignments across developers in your project teams.',
        prompt: 'Analyze workload balance for teammates in my accessible projects and suggest sprint adjustments.',
        mode: 'risk',
        icon: Gauge,
        iconTone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
      },
      {
        title: 'Sequence sprint priorities',
        description: 'Plan the highest-impact task sequence for your active project.',
        prompt: 'Generate a clear sprint execution plan breaking down our highest-priority tasks into next steps.',
        mode: 'task_assist',
        icon: ListTodo,
        iconTone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
      },
      {
        title: 'Draft stakeholder progress report',
        description: 'Summarize milestone progress for projects you manage or belong to.',
        prompt: 'Draft a concise progress report covering completed deliverables, active sprint tasks, and blockers.',
        mode: 'report',
        icon: FileText,
        iconTone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
      },
    ]
  }

  return [
    {
      title: 'Prioritize my assigned tasks for today',
      description: 'Order your active & due tasks by urgency and priority.',
      prompt: 'Prioritize my assigned tasks for today based on priority level and upcoming due dates.',
      mode: 'task_assist',
      icon: ListTodo,
      iconTone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
    },
    {
      title: 'Check my upcoming deadlines',
      description: 'Spot due dates and potential blockers in your personal queue.',
      prompt: 'Review my upcoming task deadlines and flag any risks or overdue deliverables.',
      mode: 'risk',
      icon: Clock3,
      iconTone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
    },
    {
      title: 'Break down my active work',
      description: 'Turn your current assigned tasks into clear implementation steps.',
      prompt: 'Break down my in-progress and todo tasks into practical next steps I can tackle cleanly.',
      mode: 'task_assist',
      icon: Sparkles,
      iconTone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
    },
    {
      title: 'Draft my standup summary',
      description: 'Create a quick update from your completed and active tasks.',
      prompt: 'Draft a concise daily standup update based strictly on my assigned and completed tasks.',
      mode: 'report',
      icon: FileText,
      iconTone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
  ]
}

function messageTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function renderInlineFormatting(text: string) {
  return text.split(/(\*\*.+?\*\*|`.+?`|\*.+?\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={index}
          className="rounded-md border border-slate-200/80 bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-indigo-700 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    return part
  })
}

function renderAssistantContent(content: string) {
  const lines = content.split('\n')
  const blocks: ReactNode[] = []
  let index = 0

  while (index < lines.length) {
    const blockKey = index
    const line = lines[index]
    if (!line.trim()) {
      index += 1
      continue
    }

    if (/^\s*```/.test(line)) {
      const codeLines: string[] = []
      index += 1
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        codeLines.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push(
        <pre
          key={blockKey}
          className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 px-3.5 py-2.5 font-mono text-xs leading-5 text-slate-100 dark:border-white/[0.08]"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      )
      continue
    }

    if (/^\s*(?:---|\*\*\*)\s*$/.test(line)) {
      blocks.push(<hr key={blockKey} className="my-2 border-slate-200/80 dark:border-white/[0.08]" />)
      index += 1
      continue
    }

    const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+)$/)
    if (heading) {
      const level = heading[1].length
      const Heading = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5'
      const headingClass =
        level === 1
          ? 'border-b border-slate-100 pb-1.5 pt-1 text-[15px] font-bold tracking-tight text-slate-900 dark:text-white dark:border-white/[0.08] dark:text-white'
          : level === 2
            ? 'pt-1 text-sm font-bold text-slate-900 dark:text-white'
            : 'text-[13.5px] font-semibold text-indigo-700 dark:text-indigo-300'
      blocks.push(
        <Heading key={blockKey} className={headingClass}>
          {renderInlineFormatting(heading[2])}
        </Heading>,
      )
      index += 1
      continue
    }

    const startsOrderedList = /^\s*\d+[.)]\s+/.test(line)
    const startsBulletList = /^\s*[-*]\s+/.test(line)
    if (startsOrderedList || startsBulletList) {
      const items: { text: string; details: string[] }[] = []
      const ordered = startsOrderedList

      while (index < lines.length) {
        if (!lines[index].trim()) {
          let nextLine = index + 1
          while (nextLine < lines.length && !lines[nextLine].trim()) nextLine += 1
          if (nextLine >= lines.length || !/^\s*(?:\d+[.)]|[-*])\s+/.test(lines[nextLine])) break
          index = nextLine
        }

        const currentLine = lines[index]
        const nestedBullet = currentLine.match(/^\s+[-*]\s+(.+)$/)
        if (ordered && nestedBullet && items.length) {
          items[items.length - 1].details.push(nestedBullet[1])
          index += 1
          continue
        }

        const orderedItem = currentLine.match(/^\s*\d+[.)]\s+(.+)$/)
        const bulletItem = currentLine.match(/^\s*[-*]\s+(.+)$/)
        const itemText = ordered ? orderedItem?.[1] : bulletItem?.[1]
        if (!itemText) break
        items.push({ text: itemText, details: [] })
        index += 1
      }

      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List
          key={blockKey}
          className={`${ordered ? 'list-decimal' : 'list-disc'} space-y-1.5 pl-5 leading-6 marker:font-semibold marker:text-indigo-500`}
        >
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className="pl-1">
              {renderInlineFormatting(item.text)}
              {item.details.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-slate-600 marker:text-slate-400 dark:text-slate-300">
                  {item.details.map((detail, detailIndex) => (
                    <li key={detailIndex}>{renderInlineFormatting(detail)}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </List>,
      )
      continue
    }

    const paragraph: string[] = []
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^\s*```/.test(lines[index]) &&
      !/^\s*(?:---|\*\*\*)\s*$/.test(lines[index]) &&
      !/^\s{0,3}#{1,3}\s+/.test(lines[index]) &&
      !/^\s*(?:\d+[.)]|[-*])\s+/.test(lines[index])
    ) {
      paragraph.push(lines[index])
      index += 1
    }
    blocks.push(
      <p key={blockKey} className="leading-6">
        {paragraph.map((paragraphLine, lineIndex) => (
          <Fragment key={lineIndex}>
            {lineIndex > 0 && <br />}
            {renderInlineFormatting(paragraphLine)}
          </Fragment>
        ))}
      </p>,
    )
  }

  return <div className="space-y-3">{blocks}</div>
}

export function AiAssistantPage() {
  const { profile } = useAuth()
  const [conversations, setConversations] = useState<AssistantConversation[]>([])
  const [workspaceSnapshot, setWorkspaceSnapshot] = useState<AiWorkspaceSnapshot>({
    projects: [],
    tasks: [],
    memberships: [],
    profiles: [],
    rolePermissions: [],
  })
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [historyOpen, setHistoryOpen] = useState(true)
  const [scopePopoverOpen, setScopePopoverOpen] = useState(false)
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [localEntries, setLocalEntries] = useState<FeedEntry[]>([])
  const [mode, setMode] = useState<AssistantMode>('chat')
  const [draft, setDraft] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [conversationToDelete, setConversationToDelete] = useState<AssistantConversation | null>(null)
  const [deletingConversation, setDeletingConversation] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const scopePopoverRef = useRef<HTMLDivElement>(null)
  const historyRequest = useRef(0)
  const selectedConversationRef = useRef<string | null>(null)

  const roleScope = useMemo(() => resolveAiRoleScope(profile), [profile])
  const rolePolicy = useMemo(() => getAiRolePolicySummary(profile), [profile])
  const starterCards = useMemo(() => getStarterCardsForScope(roleScope), [roleScope])

  const allScopedContext = useMemo(
    () => scopeAiWorkspaceSnapshot(workspaceSnapshot, profile),
    [workspaceSnapshot, profile],
  )
  const activeScopedContext = useMemo(
    () => scopeAiWorkspaceSnapshot(workspaceSnapshot, profile, selectedProjectId || undefined),
    [workspaceSnapshot, profile, selectedProjectId],
  )

  useEffect(() => {
    selectedConversationRef.current = selectedConversationId
  }, [selectedConversationId])

  useEffect(() => {
    if (!scopePopoverOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (scopePopoverRef.current && !scopePopoverRef.current.contains(event.target as Node)) {
        setScopePopoverOpen(false)
      }
    }
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setScopePopoverOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [scopePopoverOpen])

  const loadConversations = useCallback(async () => {
    setConversations(await listAssistantConversations())
  }, [])

  useEffect(() => {
    let active = true
    const canViewAdminOrTeam = roleScope === 'admin' || roleScope === 'project_manager'

    void Promise.all([
      // eslint-disable-next-line react/set-state-in-effect -- State is updated after the conversation and workspace queries complete.
      loadConversations(),
      supabase
        .from('projects')
        .select('id, project_name, description, created_by, manager_id, start_date, deadline, status, created_at')
        .order('project_name'),
      supabase
        .from('tasks')
        .select('*, project:projects(id, project_name), assignee:profiles!tasks_assigned_to_fkey(id, full_name)')
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase.from('project_members').select('project_id, user_id'),
      canViewAdminOrTeam
        ? supabase.from('profiles').select('id, full_name, role').order('full_name')
        : Promise.resolve({ data: [], error: null }),
      roleScope === 'admin'
        ? supabase.from('built_in_role_permissions').select('role, permissions')
        : Promise.resolve({ data: [], error: null }),
    ])
      .then(([, projectResult, taskResult, memberResult, profileResult, permissionsResult]) => {
        if (!active) return
        setWorkspaceSnapshot({
          projects: (!projectResult.error ? (projectResult.data ?? []) : []) as Project[],
          tasks: (!taskResult.error ? (taskResult.data ?? []) : []) as Task[],
          memberships: (!memberResult.error ? (memberResult.data ?? []) : []) as {
            project_id: string
            user_id: string
          }[],
          profiles: (!profileResult.error ? (profileResult.data ?? []) : []) as Pick<
            Profile,
            'id' | 'full_name' | 'role'
          >[],
          rolePermissions: (!permissionsResult.error ? (permissionsResult.data ?? []) : []) as {
            role: string
            permissions: CustomPermission[]
          }[],
        })
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load assistant conversations.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [loadConversations, roleScope])

  const feedEntries = useMemo(() => {
    const saved: FeedEntry[] = messages.map((message) => ({ kind: 'message', message }))
    return [...saved, ...localEntries].sort((a, b) => {
      const timeA = a.kind === 'message' ? a.message.created_at : a.created_at
      const timeB = b.kind === 'message' ? b.message.created_at : b.created_at
      return timeA.localeCompare(timeB)
    })
  }, [messages, localEntries])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [feedEntries, sending])

  const openConversation = async (conversationId: string) => {
    const requestId = ++historyRequest.current
    setSelectedConversationId(conversationId)
    setMessages([])
    setLocalEntries([])
    setError('')
    try {
      const history = await listAssistantMessages(conversationId)
      if (requestId === historyRequest.current) setMessages(history)
    } catch (messageError) {
      if (requestId === historyRequest.current) {
        setError(messageError instanceof Error ? messageError.message : 'Unable to load this conversation.')
      }
      return
    }
  }

  const startNewConversation = () => {
    historyRequest.current += 1
    setSelectedConversationId(null)
    setMessages([])
    setLocalEntries([])
    setDraft('')
    setError('')
    setNotice('')
  }

  const sendMessage = async (content = draft, overrideMode?: AssistantMode) => {
    const text = content.trim()
    if (!text || sending) return
    const activeMode = overrideMode ?? mode
    if (overrideMode) setMode(overrideMode)

    setError('')
    setNotice('')

    const actorName = profile?.full_name?.trim() || profile?.email || 'Workspace Member'
    const actorRole =
      roleScope === 'project_manager' && rolePolicy.roleDisplayName === 'Project manager'
        ? 'Project Manager'
        : rolePolicy.roleDisplayName || 'Developer'
    const querySnippet = text.length > 45 ? `${text.slice(0, 45)}...` : text

    // 1. Pre-flight Client-Side Intent Guardrail Interceptor
    const guardrailMatch = evaluatePromptGuardrail(text, roleScope)
    if (guardrailMatch) {
      const now = Date.now()
      const createdAtIso = new Date(now).toISOString()
      logSecurityAuditEvent({
        category: 'guardrail_block',
        actor_name: actorName,
        actor_role: actorRole,
        message: `AI Guardrail blocked restricted query: '${querySnippet}'`,
        status: 'Blocked',
        created_at: createdAtIso,
      })
      const userPromptMessage: AssistantMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        created_at: createdAtIso,
      }
      const blockedEntry: FeedEntry = {
        kind: 'blocked',
        id: crypto.randomUUID(),
        created_at: new Date(now + 1).toISOString(),
        guardrail: guardrailMatch,
        roleLabel: actorRole,
      }
      setLocalEntries((current) => [...current, { kind: 'message', message: userPromptMessage }, blockedEntry])
      setDraft('')
      return
    }

    // 2. Role-Aware Context Scoper (pre-prompt filtering + guardrail instruction injection)
    const scopedPayload = scopeAiWorkspaceSnapshot(workspaceSnapshot, profile, selectedProjectId || undefined)
    const selectedProject = scopedPayload.projects.find((project) => project.id === selectedProjectId)
    const promptForModel = selectedProject
      ? `[Role Scope: ${scopedPayload.roleLabel} | Focus on project: "${selectedProject.name}"] ${text}`
      : text

    const conversationAtSend = selectedConversationId
    setSending(true)
    const temporaryMessage: AssistantMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    }
    setMessages((current) => [...current, temporaryMessage])
    setDraft('')
    try {
      const data = await askAssistant(promptForModel, selectedConversationId, activeMode, scopedPayload)
      if (roleScope !== 'admin' && isAiResponseGuardrailRefusal(data.assistantMessage.content)) {
        logSecurityAuditEvent({
          category: 'guardrail_block',
          actor_name: actorName,
          actor_role: actorRole,
          message: `AI Guardrail blocked restricted query: '${querySnippet}'`,
          status: 'Blocked',
          created_at: data.assistantMessage.created_at,
        })
      }
      if (selectedConversationRef.current === conversationAtSend) {
        setSelectedConversationId(data.conversationId)
        setMessages((current) => [...current, data.assistantMessage])
      }
      await loadConversations()
    } catch (sendError) {
      if (sendError instanceof AssistantRequestError) {
        if (sendError.conversationId && selectedConversationRef.current === conversationAtSend) {
          setSelectedConversationId(sendError.conversationId)
          await loadConversations().catch((loadError: unknown) =>
            setError(loadError instanceof Error ? loadError.message : 'Unable to refresh conversations.'),
          )
        } else if (!sendError.conversationId && selectedConversationRef.current === conversationAtSend) {
          setMessages((current) => current.filter((item) => item.id !== temporaryMessage.id))
        }
      }
      setError(sendError instanceof Error ? sendError.message : 'Unable to send your message.')
    } finally {
      setSending(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void sendMessage()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const closeDeleteConfirmation = () => {
    if (deletingConversation) return
    setConversationToDelete(null)
    setDeleteError('')
  }

  const confirmDeleteConversation = async () => {
    if (!conversationToDelete || deletingConversation) return
    const conversation = conversationToDelete
    setError('')
    setDeleteError('')
    setDeletingConversation(true)
    try {
      await deleteAssistantConversation(conversation.id)
    } catch (deleteError) {
      setDeleteError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the conversation.')
      setDeletingConversation(false)
      return
    }
    setConversations((current) => current.filter((item) => item.id !== conversation.id))
    if (selectedConversationId === conversation.id) startNewConversation()
    setNotice('Conversation deleted.')
    setDeletingConversation(false)
    setConversationToDelete(null)
  }

  const copyResponse = async (message: AssistantMessage) => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedId(message.id)
      window.setTimeout(() => {
        setCopiedId((current) => (current === message.id ? null : current))
      }, 1800)
    } catch {
      setError('Unable to copy response to clipboard.')
    }
  }

  if (loading) return <Loading label="Loading AI assistant…" />

  const effectiveSelectedProjectId = allScopedContext.projects.some((project) => project.id === selectedProjectId)
    ? selectedProjectId
    : ''
  const selectedProjectName = allScopedContext.projects.find((project) => project.id === effectiveSelectedProjectId)?.name

  const scopePillTone =
    roleScope === 'admin'
      ? 'border-indigo-200/90 bg-indigo-50/90 text-indigo-700 hover:bg-indigo-100/80 dark:border-indigo-700/60 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-950'
      : 'border-emerald-200/90 bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100/80 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-950'

  return (
    <div className="flex h-[calc(100vh-7.25rem)] flex-col gap-3.5 overflow-hidden sm:h-[calc(100vh-8.25rem)]">
      {/* Page Header with Interactive Active Guardrail Banner / Pill */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
            <BrainCircuit size={18} />
          </span>
          <div>
            <h1 className="text-xl font-semibold leading-7 tracking-[-.025em] text-slate-900 dark:text-white sm:text-2xl dark:text-white">
              Project assistant
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Zero-leakage RBAC intelligence · Read-only
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Interactive Guardrail Role Scope Pill + Popover */}
          <div ref={scopePopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setScopePopoverOpen((prev) => !prev)}
              aria-expanded={scopePopoverOpen}
              aria-haspopup="dialog"
              className={`inline-flex min-h-9 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-2xs transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${scopePillTone}`}
            >
              <ShieldCheck size={14} className="shrink-0" />
              <span>Guardrail Active: {rolePolicy.badgeLabel}</span>
            </button>

            {scopePopoverOpen && (
              <div
                role="dialog"
                aria-label="Active AI Guardrail Policy"
                className="absolute right-0 top-11 z-40 w-[330px] rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xl sm:w-[370px] dark:border-white/[0.08] dark:bg-[#0A0A0D]"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/[0.08]">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                      Active Guardrail: {rolePolicy.badgeLabel}
                    </div>
                    <p className="mt-1 text-[11.5px] leading-4 text-slate-500 dark:text-slate-400">
                      {rolePolicy.scopeSummary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScopePopoverOpen(false)}
                    aria-label="Close guardrail summary"
                    className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Live Pre-Prompt Context Counters */}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Projects</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeScopedContext.projects.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Tasks</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeScopedContext.tasks.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Team Load</p>
                    <p
                      className={`mt-0.5 text-[11px] font-bold ${
                        activeScopedContext.teamWorkload !== null
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {activeScopedContext.teamWorkload !== null ? 'Scoped' : 'Stripped'}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 space-y-3 text-xs">
                  <div>
                    <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      AI Can Access
                    </p>
                    <ul className="space-y-1.5">
                      {rolePolicy.allowedData.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                          <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border-t border-slate-100 pt-2.5 dark:border-white/[0.08]">
                    <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">
                      Restricted &amp; Stripped
                    </p>
                    <ul className="space-y-1.5">
                      {rolePolicy.restrictedData.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-slate-500 dark:text-slate-400">
                          <LockKeyhole size={13} className="mt-0.5 shrink-0 text-rose-500 dark:text-rose-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={startNewConversation}
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
          >
            <Plus size={15} strokeWidth={2.4} /> New conversation
          </button>
        </div>
      </div>

      {error && (
        <div className="shrink-0">
          <ErrorBanner message={error} />
        </div>
      )}
      {notice && (
        <div role="status" className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {conversationToDelete && (
        <Modal title="Delete conversation?" onClose={closeDeleteConfirmation} size="max-w-md">
          <div className="space-y-5">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              Delete <span className="font-semibold text-slate-900 dark:text-white">{conversationToDelete.title}</span> and its conversation history? This action cannot be undone.
            </p>
            {deleteError && <ErrorBanner message={deleteError} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={deletingConversation} onClick={closeDeleteConfirmation}>
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={deletingConversation} onClick={() => void confirmDeleteConversation()}>
                {deletingConversation && <LoaderCircle size={15} className="animate-spin" />}
                {deletingConversation ? 'Deleting...' : 'Delete conversation'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Main AI Workspace Shell */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden lg:flex-row">
        {/* Collapsible Left History Sidebar */}
        {historyOpen && (
          <aside className="flex max-h-44 min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm lg:max-h-none lg:w-[250px] dark:border-white/[0.08] dark:bg-[#0A0A0D]">
            <div className="mb-3 flex shrink-0 items-center justify-between px-2 pt-0.5">
              <h2 className="text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">History</h2>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:bg-[#0E0E12] dark:text-slate-300">
                {conversations.length}
              </span>
            </div>

            {conversations.length ? (
              <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                {conversations.map((conversation) => (
                  <li key={conversation.id} className="group flex items-center gap-1">
                    <button
                      onClick={() => void openConversation(conversation.id)}
                      className={`min-w-0 flex-1 rounded-xl px-3 py-2.5 text-left transition ${
                        selectedConversationId === conversation.id
                          ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-200 dark:ring-indigo-800/70'
                          : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="block truncate text-xs font-semibold">{conversation.title}</span>
                      <span className="mt-1 flex items-center gap-1 text-[10.5px] text-slate-400">
                        <Clock3 size={11} />
                        {new Date(conversation.updated_at).toLocaleDateString()}
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        setDeleteError('')
                        setConversationToDelete(conversation)
                      }}
                      aria-label={`Delete ${conversation.title}`}
                      className="rounded-lg p-2 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-3 py-6 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Your saved AI conversations will appear here.
              </p>
            )}
          </aside>
        )}

        {/* Chat Workspace Panel */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
          {/* Top Context Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white px-4 py-2.5 sm:px-5 dark:border-white/[0.08] dark:bg-[#0A0A0D]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setHistoryOpen((prev) => !prev)}
                aria-label={historyOpen ? 'Collapse conversation history' : 'Expand conversation history'}
                title={historyOpen ? 'Hide history' : 'Show history'}
                className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300"
              >
                {historyOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">TeamFlow AI</h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                    <Sparkles size={10} />
                    {selectedProjectName ? `Scope: ${selectedProjectName}` : 'All accessible projects'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Pre-prompt context filtered to {activeScopedContext.projects.length}{' '}
                  {activeScopedContext.projects.length === 1 ? 'project' : 'projects'} &amp;{' '}
                  {activeScopedContext.tasks.length} {activeScopedContext.tasks.length === 1 ? 'task' : 'tasks'}.
                </p>
              </div>
            </div>

            {/* Role-Scoped Project Context Selector */}
            <div className="flex items-center gap-2">
              <FolderKanban size={14} className="shrink-0 text-slate-400" />
              <label htmlFor="ai-project-context" className="sr-only">
                Select project context
              </label>
              <select
                id="ai-project-context"
                value={effectiveSelectedProjectId}
                onChange={(event) => setSelectedProjectId(event.target.value)}
                className={`${inputClass} min-w-44 py-1.5 text-xs sm:w-52`}
              >
                <option value="">All accessible projects</option>
                {allScopedContext.projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Messages / Role-Dynamic Starter State */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50/70 p-4 sm:p-6 dark:bg-[#0A0A0D]">
            {!feedEntries.length ? (
              <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center py-4">
                <div className="mb-7 text-center">
                  <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-indigo-100 bg-indigo-50 text-indigo-600 shadow-xs dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                    <Sparkles size={22} />
                  </span>
                  <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    What would you like to analyze?
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                    Prompts below are tailored for{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">{rolePolicy.roleDisplayName}</span>{' '}
                    and scoped to{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedProjectName ?? 'your authorized workspace'}
                    </span>
                    .
                  </p>
                </div>

                {/* Role-Dynamic Clickable Quick Prompt Starter Cards */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {starterCards.map((card) => {
                    const CardIcon = card.icon
                    return (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => void sendMessage(card.prompt, card.mode)}
                        className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:hover:border-indigo-500/40"
                      >
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${card.iconTone}`}>
                          <CardIcon size={18} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-300">
                            {card.title}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">
                            {card.description}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              feedEntries.map((entry) => {
                if (entry.kind === 'blocked') {
                  return (
                    <article key={entry.id} className="flex min-w-0 gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                        <ShieldAlert size={16} />
                      </span>
                      <div className="min-w-0 max-w-[96%] flex-1 sm:max-w-[92%]">
                        <div
                          role="alert"
                          className="overflow-hidden rounded-2xl border border-rose-200/90 bg-white shadow-sm dark:border-rose-500/30 dark:bg-[#0A0A0D]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-100 bg-rose-50/75 px-4 py-2.5 sm:px-5 dark:border-rose-500/20 dark:bg-rose-950/35">
                            <div className="flex items-center gap-2">
                              <LockKeyhole size={14} className="text-rose-600 dark:text-rose-400" />
                              <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                                Access Restricted by RBAC Policy
                              </span>
                            </div>
                            <span className="rounded-full border border-rose-200 bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-200">
                              Requires {entry.guardrail.requiredRole} Role
                            </span>
                          </div>

                          <div className="space-y-3 px-4 py-3.5 text-xs leading-5 sm:px-5 dark:text-slate-200">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                                Policy: {entry.guardrail.category}
                              </span>
                              <span className="rounded-md border border-indigo-200/80 bg-indigo-50/80 px-2 py-0.5 font-semibold text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
                                Active Role: {entry.roleLabel}
                              </span>
                            </div>

                            <p className="text-sm leading-6 text-slate-700 dark:text-slate-200">
                              {entry.guardrail.reason}
                            </p>

                            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300">
                              <span className="font-semibold text-slate-900 dark:text-white">Allowed instead: </span>
                              {entry.guardrail.allowedAlternative}
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                }

                const message = entry.message
                return (
                  <article key={message.id} className={`flex min-w-0 gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${
                        message.role === 'assistant'
                          ? 'border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200'
                      }`}
                    >
                      {message.role === 'assistant' ? <BrainCircuit size={16} /> : <UserRound size={15} />}
                    </span>

                    {message.role === 'assistant' ? (
                      <div className="min-w-0 max-w-[96%] flex-1 sm:max-w-[92%]">
                        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2 sm:px-5 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">TeamFlow AI</span>
                              <time className="text-[10.5px] font-medium text-slate-400">
                                {messageTime(message.created_at)}
                              </time>
                            </div>
                            <button
                              type="button"
                              onClick={() => void copyResponse(message)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-600 dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-slate-300"
                            >
                              {copiedId === message.id ? (
                                <>
                                  <Check size={12} className="text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={12} />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                          <div className="break-words px-4 py-3.5 text-[13.5px] leading-6 text-slate-700 sm:px-5 sm:py-4 sm:text-sm dark:text-slate-200">
                            {renderAssistantContent(message.content)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="max-w-[88%] rounded-2xl rounded-tr-md bg-[#0F172A] px-4 py-3 text-white shadow-xs sm:max-w-[76%] dark:bg-indigo-600">
                        <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                        <time className="mt-1.5 block text-[10px] text-white/70">{messageTime(message.created_at)}</time>
                      </div>
                    )}
                  </article>
                )
              })
            )}

            {/* Shimmer / Typing Indicator */}
            {sending && (
              <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <LoaderCircle size={16} className="animate-spin" />
                </span>
                <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                    <Sparkles size={13} />
                    Analyzing {rolePolicy.roleDisplayName.toLowerCase()}-scoped workspace context…
                  </div>
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-2.5 w-4/5 rounded-full bg-slate-200/80 dark:bg-[#0E0E12]" />
                    <div className="h-2.5 w-3/5 rounded-full bg-slate-200/60 dark:bg-[#0E0E12]" />
                    <div className="h-2.5 w-2/3 rounded-full bg-slate-200/50 dark:bg-[#0E0E12]/50" />
                  </div>
                </div>
              </div>
            )}
            {feedEntries.length > 0 && !sending && !error && <div ref={messagesEndRef} />}
          </div>

          {/* Bottom Composer */}
          <div className="shrink-0 border-t border-slate-200/80 bg-white px-3 py-2.5 sm:px-4 sm:py-3 dark:border-white/[0.08] dark:bg-[#0A0A0D]">
            {!feedEntries.length && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {modes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      mode === item.id
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-[#0E0E12] dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 rounded-xl border border-slate-200/90 bg-slate-50/60 p-1.5 transition focus-within:border-indigo-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/15 dark:border-white/[0.08] dark:bg-[#0E0E12]"
            >
              <label className="sr-only" htmlFor="assistant-message">
                Message TeamFlow AI
              </label>
              <textarea
                id="assistant-message"
                rows={1}
                maxLength={4000}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Ask as ${rolePolicy.roleDisplayName} about your permitted workspace…`}
                className="max-h-24 min-h-[36px] flex-1 resize-y bg-transparent px-2.5 py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
              >
                {sending ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={14} />}
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
            <p className="mt-1.5 text-center text-[10.5px] text-slate-400">
              AI responses are scoped by RBAC guardrails. Verify important decisions with your team.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
