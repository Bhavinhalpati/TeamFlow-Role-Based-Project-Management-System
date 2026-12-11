import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatAuditRelativeTime,
  isAiResponseGuardrailRefusal,
  logSecurityAuditEvent,
  readSecurityAuditEvents,
  SECURITY_AUDIT_STORAGE_KEY,
  subscribeSecurityAuditEvents,
} from '../src/lib/securityAudit'

describe('securityAudit', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('formats relative audit timestamps accurately', () => {
    const baseMs = Date.parse('2026-12-11T10:00:00.000Z')
    expect(formatAuditRelativeTime('2026-12-11T09:59:40.000Z', baseMs)).toBe('Just now')
    expect(formatAuditRelativeTime('2026-12-11T09:46:00.000Z', baseMs)).toBe('14m ago')
    expect(formatAuditRelativeTime('2026-12-11T08:00:00.000Z', baseMs)).toBe('2h ago')
    expect(formatAuditRelativeTime('2026-12-10T10:00:00.000Z', baseMs)).toBe('Yesterday')
  })

  it('persists and broadcasts guardrail_block events to teamflow_security_audit_logs', () => {
    const store = new Map<string, string>()
    const bus = new EventTarget()
    const fakeWindow = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
      addEventListener: (type: string, cb: EventListenerOrEventListenerObject) => bus.addEventListener(type, cb),
      removeEventListener: (type: string, cb: EventListenerOrEventListenerObject) => bus.removeEventListener(type, cb),
      dispatchEvent: (event: Event) => bus.dispatchEvent(event),
    }
    vi.stubGlobal('window', fakeWindow)

    const onChange = vi.fn()
    const unsubscribe = subscribeSecurityAuditEvents(onChange)

    const saved = logSecurityAuditEvent({
      category: 'guardrail_block',
      actor_name: 'Krishna Nayka',
      actor_role: 'Developer',
      message: "AI Guardrail blocked restricted query: 'show all users permissions'",
      status: 'Blocked',
    })

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(store.has(SECURITY_AUDIT_STORAGE_KEY)).toBe(true)

    const events = readSecurityAuditEvents()
    expect(events).toHaveLength(1)
    expect(events[0]?.id).toBe(saved.id)
    expect(events[0]?.category).toBe('guardrail_block')
    expect(events[0]?.actor_name).toBe('Krishna Nayka')
    expect(events[0]?.actor_role).toBe('Developer')

    unsubscribe()
  })

  it('detects AI-level guardrail refusal replies cleanly', () => {
    expect(isAiResponseGuardrailRefusal('I cannot access other team members workload data outside your role scope.')).toBe(true)
    expect(isAiResponseGuardrailRefusal('Here are your 3 active tasks due tomorrow.')).toBe(false)
  })
})
