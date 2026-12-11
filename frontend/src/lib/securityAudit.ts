import { supabase } from './supabase'

export type AuditCategory = 'role_change' | 'guardrail_block'

export interface SecurityAuditEvent {
  id: string
  category: AuditCategory
  actor_name: string
  actor_role: string
  message: string
  status: 'Blocked' | 'Verified'
  created_at: string
  isRealtime?: boolean
}

export const SECURITY_AUDIT_STORAGE_KEY = 'teamflow_security_audit_logs'
const LEGACY_AUDIT_STORAGE_KEY = 'teamflow-security-audit-log'
export const SECURITY_AUDIT_EVENT_NAME = 'teamflow-audit-updated'
const MAX_STORED_AUDIT_EVENTS = 50

let remoteAuditTableUnavailable = false

function isMissingTableError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  const code = error.code ?? ''
  const msg = (error.message ?? '').toLowerCase()
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  )
}

function normalizeStoredRecord(raw: unknown): SecurityAuditEvent | null {
  if (typeof raw !== 'object' || raw === null) return null
  const item = raw as Record<string, unknown>
  if (typeof item.id !== 'string') return null

  const category: AuditCategory | null =
    item.category === 'guardrail_block' || item.category === 'ai_guardrail'
      ? 'guardrail_block'
      : item.category === 'role_change'
        ? 'role_change'
        : null
  if (!category) return null

  const actorName = typeof item.actor_name === 'string' ? item.actor_name : typeof item.actorName === 'string' ? item.actorName : ''
  const actorRole = typeof item.actor_role === 'string' ? item.actor_role : typeof item.actorRole === 'string' ? item.actorRole : ''
  const message = typeof item.message === 'string' ? item.message : typeof item.description === 'string' ? item.description : ''
  const createdAt = typeof item.created_at === 'string' ? item.created_at : typeof item.createdAt === 'string' ? item.createdAt : ''
  const status = item.status === 'Blocked' || item.status === 'Verified' ? item.status : null

  if (!actorName || !actorRole || !message || !createdAt || !status) return null

  return {
    id: item.id,
    category,
    actor_name: actorName,
    actor_role: actorRole,
    message,
    status,
    created_at: createdAt,
    isRealtime: Boolean(item.isRealtime),
  }
}

export function readSecurityAuditEvents(): SecurityAuditEvent[] {
  if (typeof window === 'undefined') return []
  try {
    const rawPrimary = window.localStorage.getItem(SECURITY_AUDIT_STORAGE_KEY)
    const rawLegacy = window.localStorage.getItem(LEGACY_AUDIT_STORAGE_KEY)
    const entries: SecurityAuditEvent[] = []
    const seenIds = new Set<string>()

    for (const raw of [rawPrimary, rawLegacy]) {
      if (!raw) continue
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) continue
      for (const item of parsed) {
        const normalized = normalizeStoredRecord(item)
        if (normalized && !seenIds.has(normalized.id)) {
          seenIds.add(normalized.id)
          entries.push(normalized)
        }
      }
    }

    return entries.sort((a, b) => b.created_at.localeCompare(a.created_at))
  } catch {
    return []
  }
}

export async function fetchSupabaseAuditEvents(): Promise<SecurityAuditEvent[]> {
  if (remoteAuditTableUnavailable) return []
  try {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('id, category, actor_name, actor_role, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      if (isMissingTableError(error)) remoteAuditTableUnavailable = true
      return []
    }

    const entries: SecurityAuditEvent[] = []
    for (const row of data ?? []) {
      const normalized = normalizeStoredRecord(row)
      if (normalized) entries.push(normalized)
    }
    return entries
  } catch {
    return []
  }
}

export function logSecurityAuditEvent(
  input: Omit<SecurityAuditEvent, 'id' | 'created_at' | 'isRealtime'> & {
    id?: string
    created_at?: string
  },
): SecurityAuditEvent {
  const entry: SecurityAuditEvent = {
    id:
      input.id ??
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    category: input.category,
    actor_name: input.actor_name.trim() || 'Workspace Member',
    actor_role: input.actor_role.trim() || 'Member',
    message: input.message.trim(),
    status: input.status,
    created_at: input.created_at ?? new Date().toISOString(),
    isRealtime: true,
  }

  if (typeof window !== 'undefined') {
    const existing = readSecurityAuditEvents()
    const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, MAX_STORED_AUDIT_EVENTS)
    try {
      window.localStorage.setItem(SECURITY_AUDIT_STORAGE_KEY, JSON.stringify(next))
      window.dispatchEvent(new CustomEvent(SECURITY_AUDIT_EVENT_NAME, { detail: entry }))
    } catch {
      // Ignore storage quota issues so caller UX is never blocked.
    }
  }

  if (!remoteAuditTableUnavailable) {
    void (async () => {
      try {
        const { error } = await supabase.from('audit_logs').insert({
          id: entry.id,
          category: entry.category,
          actor_name: entry.actor_name,
          actor_role: entry.actor_role,
          message: entry.message,
          status: entry.status,
          created_at: entry.created_at,
        })
        if (error && isMissingTableError(error)) {
          remoteAuditTableUnavailable = true
        }
      } catch {
        // Gracefully ignore missing audit_logs table or network errors.
      }
    })()
  }

  return entry
}

export function subscribeSecurityAuditEvents(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SECURITY_AUDIT_STORAGE_KEY) {
      listener()
    }
  }
  const handleCustom = () => listener()

  window.addEventListener('storage', handleStorage)
  window.addEventListener(SECURITY_AUDIT_EVENT_NAME, handleCustom)

  return () => {
    window.removeEventListener('storage', handleStorage)
    window.removeEventListener(SECURITY_AUDIT_EVENT_NAME, handleCustom)
  }
}

export function isAiResponseGuardrailRefusal(content: string): boolean {
  return /\b(cannot\s+(?:access|share|reveal|provide|view|disclose|show)|outside\s+(?:your|the)\s+(?:role|scope|authorized)|restricted\s+to\s+(?:admin|administrator|manager)|not\s+(?:authorized|permitted|included\s+in\s+your)|no\s+access\s+to|rbac\s+policy)\b/i.test(
    content,
  )
}

export function formatAuditRelativeTime(isoDate: string, nowMs: number): string {
  const timestamp = new Date(isoDate).getTime()
  if (Number.isNaN(timestamp)) return 'Recently'
  const diffMs = Math.max(0, nowMs - timestamp)
  if (diffMs < 60_000) return 'Just now'
  const diffMinutes = Math.floor(diffMs / 60_000)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return new Date(isoDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
