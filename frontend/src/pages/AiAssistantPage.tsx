import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { BrainCircuit, CheckCircle2, Clock3, LoaderCircle, Plus, Send, Trash2, UserRound } from 'lucide-react'
import { Button, ErrorBanner, inputClass, Loading } from '../components/ui'
import { askAssistant, AssistantRequestError, deleteAssistantConversation, listAssistantConversations, listAssistantMessages, type AssistantConversation, type AssistantMessage, type AssistantMode } from '../services/aiAssistantService'

const modes: { id: AssistantMode; label: string; prompt: string }[] = [
  { id: 'chat', label: 'Ask anything', prompt: 'What should I focus on today?' },
  { id: 'task_assist', label: 'Plan work', prompt: 'Help me break down my highest-priority work into clear next steps.' },
  { id: 'risk', label: 'Find risks', prompt: 'Based on the project data, what delivery risks should I pay attention to?' },
  { id: 'report', label: 'Progress report', prompt: 'Summarize current progress, upcoming deadlines, and any blockers.' },
]

function messageTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function AiAssistantPage() {
  const [conversations, setConversations] = useState<AssistantConversation[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [mode, setMode] = useState<AssistantMode>('chat')
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const historyRequest = useRef(0)
  const selectedConversationRef = useRef<string | null>(null)

  useEffect(() => { selectedConversationRef.current = selectedConversationId }, [selectedConversationId])

  const loadConversations = useCallback(async () => {
    setConversations(await listAssistantConversations())
  }, [])

  useEffect(() => {
    let active = true
    void loadConversations()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load assistant conversations.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadConversations])

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, sending])

  const openConversation = async (conversationId: string) => {
    const requestId = ++historyRequest.current
    setSelectedConversationId(conversationId)
    setMessages([])
    setError('')
    try {
      const history = await listAssistantMessages(conversationId)
      if (requestId === historyRequest.current) setMessages(history)
    } catch (messageError) {
      if (requestId === historyRequest.current) setError(messageError instanceof Error ? messageError.message : 'Unable to load this conversation.')
      return
    }
  }

  const startNewConversation = () => {
    historyRequest.current += 1
    setSelectedConversationId(null)
    setMessages([])
    setDraft('')
    setError('')
    setNotice('')
  }

  const sendMessage = async (content = draft) => {
    const text = content.trim()
    if (!text || sending) return
    const conversationAtSend = selectedConversationId
    setError('')
    setNotice('')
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
      const data = await askAssistant(text, selectedConversationId, mode)
      if (selectedConversationRef.current === conversationAtSend) {
        setSelectedConversationId(data.conversationId)
        setMessages((current) => [...current, data.assistantMessage])
      }
      await loadConversations()
    } catch (sendError) {
      if (sendError instanceof AssistantRequestError) {
        if (sendError.conversationId && selectedConversationRef.current === conversationAtSend) {
          setSelectedConversationId(sendError.conversationId)
          await loadConversations().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Unable to refresh conversations.'))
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

  const deleteConversation = async (conversation: AssistantConversation) => {
    if (!window.confirm(`Delete "${conversation.title}" and its conversation history?`)) return
    setError('')
    try {
      await deleteAssistantConversation(conversation.id)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the conversation.')
      return
    }
    setConversations((current) => current.filter((item) => item.id !== conversation.id))
    if (selectedConversationId === conversation.id) startNewConversation()
    setNotice('Conversation deleted.')
  }

  if (loading) return <Loading label="Loading AI assistant…" />

  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-pale text-brand"><BrainCircuit size={20} /></span><h1 className="text-[1.65rem] leading-8 font-semibold tracking-tight text-ink">Project assistant</h1></div>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Get clear answers from the workspace information your account is allowed to see.</p>
      </div>
      <Button variant="secondary" onClick={startNewConversation}><Plus size={17} /> New conversation</Button>
    </div>
    {error && <ErrorBanner message={error} />}
    {notice && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

    <div className="grid gap-5 lg:grid-cols-[270px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-3 flex items-center justify-between px-2 pt-1">
          <h2 className="text-xs font-bold uppercase tracking-[.13em] text-slate-400">Your conversations</h2>
          <span className="text-xs text-slate-400">{conversations.length}</span>
        </div>
        {conversations.length ? <ul className="max-h-[55vh] space-y-1 overflow-y-auto">
          {conversations.map((conversation) => <li key={conversation.id} className="group flex items-center gap-1">
            <button onClick={() => void openConversation(conversation.id)} className={`min-w-0 flex-1 rounded-xl px-3 py-2.5 text-left transition ${selectedConversationId === conversation.id ? 'bg-brand-pale text-brand' : 'text-slate-600 hover:bg-slate-50'}`}>
              <span className="block truncate text-sm font-semibold">{conversation.title}</span>
              <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-400"><Clock3 size={12} />{new Date(conversation.updated_at).toLocaleDateString()}</span>
            </button>
            <button onClick={() => void deleteConversation(conversation)} aria-label={`Delete ${conversation.title}`} className="rounded-lg p-2 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 group-hover:opacity-100"><Trash2 size={15} /></button>
          </li>)}
        </ul> : <p className="px-3 py-5 text-sm leading-6 text-muted">Your saved conversations will appear here.</p>}
      </aside>

      <section className="flex min-h-[68vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand text-white"><BrainCircuit size={21} /></span>
          <div className="min-w-0 flex-1"><h2 className="font-bold text-ink">TeamFlow AI</h2><p className="text-xs text-muted">Read-only assistance · workspace-scoped</p></div>
          <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 sm:inline-flex"><CheckCircle2 size={13} /> Private context</span>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto bg-slate-50 p-4 sm:p-6">
          {!messages.length ? <div className="mx-auto flex min-h-[390px] max-w-2xl flex-col justify-center">
            <div className="mb-6 text-center">
              <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-brand-pale text-brand"><BrainCircuit size={22} /></span>
              <h3 className="text-xl font-bold tracking-tight text-ink">What would you like to work through?</h3>
              <p className="mt-2 text-sm leading-6 text-muted">Answers are based on authorized TeamFlow data. The assistant cannot make project or task changes.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {modes.map((item) => <button key={item.id} onClick={() => { setMode(item.id); setDraft(item.prompt) }} className={`rounded-xl border px-4 py-3 text-left transition ${mode === item.id ? 'border-brand/30 bg-brand-pale/60' : 'border-slate-200 bg-white hover:border-brand/25 hover:bg-brand-pale/30'}`}>
                <span className="block text-sm font-semibold text-ink">{item.label}</span><span className="mt-1 block text-xs leading-5 text-muted">{item.prompt}</span>
              </button>)}
            </div>
          </div> : messages.map((message) => <article key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${message.role === 'assistant' ? 'bg-brand-pale text-brand' : 'bg-slate-200 text-slate-700'}`}>{message.role === 'assistant' ? <BrainCircuit size={17} /> : <UserRound size={16} />}</span>
            <div className={`max-w-[88%] rounded-xl px-4 py-3 sm:max-w-[78%] ${message.role === 'assistant' ? 'border border-slate-200 bg-white' : 'bg-brand text-white'}`}>
              <p className={`whitespace-pre-wrap break-words text-sm leading-6 ${message.role === 'assistant' ? 'text-slate-700' : 'text-white'}`}>{message.content}</p>
              <time className={`mt-2 block text-[10px] ${message.role === 'assistant' ? 'text-slate-400' : 'text-white/70'}`}>{messageTime(message.created_at)}</time>
            </div>
          </article>)}
          {sending && <div className="flex items-center gap-3 text-sm text-muted"><span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-pale text-brand"><BrainCircuit size={17} /></span><span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3"><LoaderCircle size={15} className="animate-spin text-brand" /> Reviewing authorized workspace data…</span></div>}
          {messages.length > 0 && !sending && !error && <div ref={messagesEndRef} />}
        </div>

        <div className="border-t border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap gap-2">
            {modes.map((item) => <button key={item.id} onClick={() => setMode(item.id)} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${mode === item.id ? 'bg-brand-pale text-brand' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{item.label}</button>)}
          </div>
          <form onSubmit={handleSubmit} className="flex items-end gap-3">
            <label className="sr-only" htmlFor="assistant-message">Message TeamFlow AI</label>
            <textarea id="assistant-message" rows={2} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder="Ask about your projects, tasks, deadlines, or workload…" className={`${inputClass} max-h-36 min-h-[56px] resize-y`} />
            <Button type="submit" className="h-[52px] shrink-0 px-4" disabled={sending || !draft.trim()} aria-label="Send message"><Send size={17} /><span className="hidden sm:inline">Send</span></Button>
          </form>
          <p className="mt-2 text-center text-[11px] text-slate-400">AI responses can be inaccurate. Verify important decisions with your team.</p>
        </div>
      </section>
    </div>

  </div>
}
