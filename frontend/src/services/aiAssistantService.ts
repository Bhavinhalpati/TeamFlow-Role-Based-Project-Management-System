import { supabase } from '../lib/supabase'
import type { ScopedAiContextPayload } from '../lib/aiGuardrails'

export type AssistantMode = 'chat' | 'task_assist' | 'risk' | 'report'
export type AssistantConversation = { id: string; title: string; updated_at: string }
export type AssistantMessage = { id: string; role: 'user' | 'assistant'; content: string; created_at: string }
export type AssistantResponse = { conversationId: string; assistantMessage: AssistantMessage }

export class AssistantRequestError extends Error {
  conversationId?: string

  constructor(message: string, conversationId?: string) {
    super(message)
    this.name = 'AssistantRequestError'
    this.conversationId = conversationId
  }
}

export async function listAssistantConversations() {
  const { data, error } = await supabase
    .from('ai_conversations')
    .select('id, title, updated_at')
    .order('updated_at', { ascending: false })
    .limit(40)
  if (error) throw error
  return (data ?? []) as AssistantConversation[]
}

export async function listAssistantMessages(conversationId: string) {
  const { data, error } = await supabase
    .from('ai_messages')
    .select('id, role, content, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return ((data ?? []) as AssistantMessage[]).reverse()
}

export async function askAssistant(
  message: string,
  conversationId: string | null,
  mode: AssistantMode,
  scopedPayload?: ScopedAiContextPayload,
) {
  const compactScopedContext = scopedPayload
    ? {
        roleScope: scopedPayload.roleScope,
        roleLabel: scopedPayload.roleLabel,
        projects: scopedPayload.projects.slice(0, 20),
        tasks: scopedPayload.tasks.slice(0, 35),
        teamWorkload: scopedPayload.teamWorkload?.slice(0, 15) ?? null,
        rolePermissionsSummary: scopedPayload.rolePermissionsSummary,
        strippedCategories: scopedPayload.strippedCategories,
      }
    : undefined

  const { data, error } = await supabase.functions.invoke<AssistantResponse>('ai-project-assistant', {
    body: {
      message,
      conversationId,
      mode,
      ...(scopedPayload
        ? {
            roleScope: scopedPayload.roleScope,
            guardrailInstruction: scopedPayload.systemGuardrailInstruction,
            scopedContext: compactScopedContext,
          }
        : {}),
    },
  })
  if (error) {
    if (typeof error === 'object' && 'context' in error && error.context instanceof Response) {
      let responseBody: { error?: unknown; conversationId?: unknown }
      try {
        responseBody = await error.context.json() as { error?: unknown; conversationId?: unknown }
      } catch {
        throw new AssistantRequestError(`The assistant function returned an unreadable response (HTTP ${error.context.status}). Check the function logs in Supabase.`)
      }
      throw new AssistantRequestError(
        typeof responseBody.error === 'string' ? responseBody.error : `The assistant function returned an error (HTTP ${error.context.status}). Check the function logs in Supabase.`,
        typeof responseBody.conversationId === 'string' ? responseBody.conversationId : undefined,
      )
    }
    if (error.name === 'FunctionsFetchError' || /failed to send a request to the edge function/i.test(error.message)) {
      throw new AssistantRequestError('TeamFlow could not reach the AI Edge Function. Confirm that ai-project-assistant is deployed to the same Supabase project configured in frontend/.env.local, then check Supabase Edge Function logs and your network connection.')
    }
    throw new AssistantRequestError(error.message || 'The assistant request failed. Please try again.')
  }
  if (!data?.conversationId || !data.assistantMessage) throw new Error('The assistant returned an incomplete response.')
  return data
}

export async function deleteAssistantConversation(conversationId: string) {
  const { error } = await supabase.from('ai_conversations').delete().eq('id', conversationId)
  if (error) throw error
}
