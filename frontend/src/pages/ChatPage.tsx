import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Paperclip, Plus, Search, Send, Users, X, MessageCircle, UserRound, LoaderCircle, Reply, Trash2, AtSign, Pencil } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { hasPermission } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import {
  changeProjectChatMember,
  createChatAttachmentUrl,
  deleteChatMessage,
  editChatMessage,
  listChatCandidates,
  listChatConversationMembers,
  listProjectChatCandidates,
  loadChatConversation,
  loadChatWorkspace,
  sendChatMessage,
  startDirectChat,
  startProjectChat,
  toggleChatReaction,
  uploadChatAttachment,
  type ChatAttachment,
  type ChatCandidate,
  type ChatConversation,
  type ChatMember,
  type ChatMessage,
  type ChatProject,
} from '../services/chatService'

const reactionChoices = ['👍', '❤️', '🎉']

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'U'
}

function relativeTime(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function ChatPage() {
  const { profile } = useAuth()
  const profileId = profile?.id
  const [searchParams, setSearchParams] = useSearchParams()
  const canManageProjects = hasPermission(profile, 'tasks.manage')
  const [conversations, setConversations] = useState<ChatConversation[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [members, setMembers] = useState<ChatMember[]>([])
  const [onlineIds, setOnlineIds] = useState<string[]>([])
  const [typingIds, setTypingIds] = useState<string[]>([])
  const [projects, setProjects] = useState<ChatProject[]>([])
  const [candidates, setCandidates] = useState<ChatCandidate[]>([])
  const [projectCandidates, setProjectCandidates] = useState<ChatCandidate[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedMentions, setSelectedMentions] = useState<string[]>([])
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null)
  const [newChatOpen, setNewChatOpen] = useState(false)
  const [newChatType, setNewChatType] = useState<'direct' | 'project'>('direct')
  const [groupName, setGroupName] = useState('')
  const [projectId, setProjectId] = useState('')
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([])
  const [memberDialogOpen, setMemberDialogOpen] = useState(false)
  const [memberToAdd, setMemberToAdd] = useState('')
  const [query, setQuery] = useState('')
  const [showMentionPicker, setShowMentionPicker] = useState(false)
  const [channelError, setChannelError] = useState('')
  const endOfMessagesRef = useRef<HTMLDivElement>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const typingTimer = useRef<number | null>(null)
  const remoteTypingTimers = useRef(new Map<string, number>())
  const detailRequest = useRef(0)
  const requestedConversationId = searchParams.get('conversation')
  const selectedId = conversations.some((conversation) => conversation.conversation_id === requestedConversationId)
    ? requestedConversationId
    : null
  const selectedConversation = conversations.find((item) => item.conversation_id === selectedId) ?? null

  const loadConversations = useCallback(async () => {
    const workspace = await loadChatWorkspace()
    setConversations(workspace.conversations)
    setProjects(workspace.projects)
  }, [])

  const markConversationNotificationsRead = useCallback(async (conversationId: string) => {
    if (!profileId) return
    try {
      const { error: updateError } = await supabase.from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('recipient_id', profileId)
        .eq('conversation_id', conversationId)
        .in('notification_type', ['chat_message', 'chat_mention', 'chat_reply', 'group_invite'])
        .is('read_at', null)
      if (updateError) setError(`Unable to mark chat notifications as read: ${updateError.message}`)
    } catch (updateError) {
      setError(updateError instanceof Error
        ? `Unable to mark chat notifications as read: ${updateError.message}`
        : 'Unable to mark chat notifications as read.')
    }
  }, [profileId])

  const loadConversationDetails = useCallback(async (conversationId: string) => {
    const requestId = ++detailRequest.current
    if (!profileId) throw new Error('Your TeamFlow profile is unavailable.')
    const detail = await loadChatConversation(conversationId, profileId)
    if (requestId !== detailRequest.current) return
    setMessages(detail.messages)
    setMembers(detail.members)
    setConversations((current) => current.map((conversation) =>
      conversation.conversation_id === conversationId ? { ...conversation, last_read_at: detail.readAt, unread_count: 0 } : conversation,
    ))
    void markConversationNotificationsRead(conversationId)
  }, [markConversationNotificationsRead, profileId])

  useEffect(() => {
    let active = true
    void loadConversations()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load conversations.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadConversations])

  useEffect(() => {
    if (!selectedId) {
      return
    }
    let active = true
    void loadConversationDetails(selectedId).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load this conversation.')
    })
    return () => { active = false }
  }, [loadConversationDetails, selectedId])

  useEffect(() => {
    if (!selectedId || !profileId) return
    let active = true
    const remoteTimers = remoteTypingTimers.current
    const channel = supabase.channel(`teamflow-chat:${selectedId}`, {
      config: { private: true, presence: { key: profileId }, broadcast: { self: false } },
    })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'chat_messages',
        filter: `conversation_id=eq.${selectedId}`,
      }, () => {
        void Promise.all([loadConversationDetails(selectedId), loadConversations()])
          .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Unable to refresh chat.'))
      })
      .on('presence', { event: 'sync' }, () => {
        if (active) setOnlineIds(Object.keys(channel.presenceState()))
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!active || typeof payload?.userId !== 'string' || payload.userId === profileId) return
        const typingUserId = payload.userId
        const existingTimer = remoteTimers.get(typingUserId)
        if (existingTimer) window.clearTimeout(existingTimer)
        if (payload.typing) {
          setTypingIds((current) => [...new Set([...current, typingUserId])])
          remoteTimers.set(typingUserId, window.setTimeout(() => {
            setTypingIds((current) => current.filter((id) => id !== typingUserId))
            remoteTimers.delete(typingUserId)
          }, 3000))
        } else {
          setTypingIds((current) => current.filter((id) => id !== typingUserId))
          remoteTimers.delete(typingUserId)
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setChannelError('')
          void channel.track({ user_id: profileId })
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setChannelError('Live chat is unavailable. You can still send messages; refresh to reconnect.')
        }
      })
    channelRef.current = channel
    return () => {
      active = false
      channelRef.current = null
      if (typingTimer.current) window.clearTimeout(typingTimer.current)
      remoteTimers.forEach((timer) => window.clearTimeout(timer))
      remoteTimers.clear()
      setOnlineIds([])
      setTypingIds([])
      void supabase.removeChannel(channel)
    }
  }, [loadConversationDetails, loadConversations, profileId, selectedId])

  useEffect(() => { endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages])

  const selectConversation = (conversationId: string) => {
    setSearchParams({ conversation: conversationId })
    setError('')
    setMessages([])
    setMembers([])
    setDraft('')
    setReplyingTo(null)
    setEditingMessage(null)
  }

  const openNewChat = async () => {
    setError('')
    setNewChatType('direct')
    setGroupName('')
    setProjectId(projects[0]?.id ?? '')
    setGroupMemberIds([])
    setNewChatOpen(true)
    try {
      setCandidates(await listChatCandidates())
    } catch (candidateError) {
      setError(candidateError instanceof Error ? candidateError.message : 'Unable to load teammates.')
    }
  }

  useEffect(() => {
    if (!newChatOpen || newChatType !== 'project' || !projectId) return
    let active = true
    void listProjectChatCandidates(projectId)
      .then((data) => {
        if (!active) return
        setProjectCandidates(data)
      })
      .catch((candidateError: unknown) => {
        if (active) setError(candidateError instanceof Error ? candidateError.message : 'Unable to load project members.')
      })
    return () => { active = false }
  }, [newChatOpen, newChatType, projectId])

  const createConversation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const conversationId = newChatType === 'direct'
        ? await startDirectChat(groupMemberIds[0])
        : await startProjectChat(projectId, groupName.trim(), groupMemberIds)
      await loadConversations()
      setNewChatOpen(false)
      selectConversation(conversationId)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create the conversation.')
    } finally {
      setBusy(false)
    }
  }

  const sendTyping = () => {
    const channel = channelRef.current
    if (!channel || !profile?.id) return
    void channel.send({ type: 'broadcast', event: 'typing', payload: { userId: profile.id, typing: true } })
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      void channel.send({ type: 'broadcast', event: 'typing', payload: { userId: profile.id, typing: false } })
    }, 1400)
  }

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedId || (!draft.trim() && !selectedFile) || busy) return
    if (editingMessage) {
      setBusy(true)
      setError('')
      try {
        await editChatMessage(editingMessage.id, draft)
        setDraft('')
        setEditingMessage(null)
        await Promise.all([loadConversationDetails(selectedId), loadConversations()])
      } catch (editError) {
        setError(editError instanceof Error ? editError.message : 'Unable to edit the message.')
      } finally {
        setBusy(false)
      }
      return
    }
    if (selectedFile && selectedFile.size > 10 * 1024 * 1024) {
      setError('Chat attachments must be 10 MB or smaller.')
      return
    }
    if (selectedFile && selectedFile.name.length > 255) {
      setError('Attachment names must be 255 characters or fewer.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const content = draft.trim() || (selectedFile ? 'Shared an attachment.' : '')
      const messageId = await sendChatMessage(selectedId, content, replyingTo?.id ?? null, selectedMentions)

      if (selectedFile) {
        try {
          if (!profile?.id) throw new Error('Your TeamFlow profile is unavailable.')
          await uploadChatAttachment(selectedId, messageId, profile.id, selectedFile)
        } catch (attachmentError) {
          setError(`Message sent, but ${attachmentError instanceof Error ? attachmentError.message : 'attachment upload failed.'}`)
        }
      }
      setDraft('')
      setSelectedFile(null)
      setSelectedMentions([])
      setReplyingTo(null)
      await Promise.all([loadConversationDetails(selectedId), loadConversations()])
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Unable to send or refresh your message.')
    } finally {
      setBusy(false)
    }
  }

  const toggleReaction = async (message: ChatMessage, reaction: string) => {
    if (!profile?.id) return
    try {
      await toggleChatReaction(message, profile.id, reaction)
      if (selectedId) await loadConversationDetails(selectedId)
    } catch (reactionError) {
      setError(reactionError instanceof Error ? reactionError.message : 'Unable to update the reaction.')
    }
  }

  const deleteMessage = async (message: ChatMessage) => {
    if (!window.confirm('Delete this message for everyone in the conversation?')) return
    setError('')
    try {
      await deleteChatMessage(message)
      if (selectedId) await Promise.all([loadConversationDetails(selectedId), loadConversations()])
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the message.')
    }
  }

  const beginEditMessage = (message: ChatMessage) => {
    setEditingMessage(message)
    setDraft(message.content)
    setReplyingTo(null)
    setSelectedFile(null)
    setSelectedMentions([])
    setError('')
  }

  const cancelEditMessage = () => {
    setEditingMessage(null)
    setDraft('')
  }

  const openAttachment = async (attachment: ChatAttachment) => {
    try {
      const signedUrl = await createChatAttachmentUrl(attachment)
      window.open(signedUrl, '_blank', 'noopener,noreferrer')
    } catch (signedError) {
      setError(signedError instanceof Error ? signedError.message : 'Unable to open the attachment.')
    }
  }

  const manageMember = async (targetUser: string, shouldAdd: boolean) => {
    if (!selectedId) return
    try {
      await changeProjectChatMember(selectedId, targetUser, shouldAdd)
      if (!shouldAdd && targetUser === profile?.id) {
        setMemberDialogOpen(false)
        setSearchParams({}, { replace: true })
        await loadConversations()
        return
      }
      if (!selectedConversation?.project_id) throw new Error('Project group data is unavailable.')
      const [updatedMembers, updatedCandidates] = await Promise.all([
        listChatConversationMembers(selectedId),
        listProjectChatCandidates(selectedConversation.project_id),
      ])
      setMembers(updatedMembers)
      setProjectCandidates(updatedCandidates)
      setMemberToAdd('')
      await loadConversations()
    } catch (memberError) {
      setError(memberError instanceof Error ? memberError.message : 'Unable to manage group members.')
    }
  }

  const insertMention = (member: ChatMember) => {
    const mentionText = `@${member.full_name.replace(/\s+/g, '_')}`
    setDraft((current) => `${current}${current && !current.endsWith(' ') ? ' ' : ''}${mentionText} `)
    setSelectedMentions((current) => [...new Set([...current, member.user_id])])
    setShowMentionPicker(false)
  }

  const visibleConversations = useMemo(() => conversations.filter((conversation) => {
    const label = conversation.conversation_type === 'project'
      ? conversation.conversation_name ?? ''
      : conversation.direct_peer_name ?? 'Direct message'
    return `${label} ${conversation.last_message_preview ?? ''}`.toLowerCase().includes(query.toLowerCase())
  }), [conversations, query])
  const isProjectManager = selectedConversation?.conversation_type === 'project' && canManageProjects
  const otherTypingNames = typingIds
    .map((id) => members.find((member) => member.user_id === id)?.full_name)
    .filter((name): name is string => Boolean(name))

  if (loading) return <Loading label="Loading team chat…" />

  return <div className="space-y-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><h1 className="text-[1.65rem] leading-8 font-semibold tracking-tight text-ink">Team chat</h1><p className="mt-2 text-sm text-muted">Private messages and project conversations, secured by membership.</p></div>
      <Button onClick={() => void openNewChat()}><Plus size={17} /> New conversation</Button>
    </div>
    {error && <ErrorBanner message={error} />}
    {channelError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{channelError}</p>}

    <div className="grid min-h-[72vh] overflow-hidden rounded-2xl border border-slate-200/80 bg-white lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className={`border-b border-slate-200 lg:border-b-0 lg:border-r ${selectedId ? 'hidden lg:block' : ''}`}>
        <div className="border-b border-slate-200 p-4">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-ink">Conversations</h2><p className="mt-0.5 text-xs text-muted">{conversations.length} active</p></div><button onClick={() => void openNewChat()} aria-label="Start a conversation" className="rounded-xl bg-brand-pale p-2 text-brand hover:bg-brand/15"><Plus size={18} /></button></div>
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} pl-9`} placeholder="Search conversations…" /></div>
        </div>
        {visibleConversations.length ? <ul className="max-h-[65vh] overflow-y-auto p-2">
          {visibleConversations.map((conversation) => {
            const name = conversation.conversation_type === 'project'
              ? conversation.conversation_name ?? 'Project group'
              : conversation.direct_peer_name ?? 'Direct message'
            return <li key={conversation.conversation_id}>
              <button onClick={() => selectConversation(conversation.conversation_id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${selectedId === conversation.conversation_id ? 'bg-brand-pale/70' : 'hover:bg-slate-50'}`}>
                <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${conversation.conversation_type === 'project' ? 'bg-sky-50 text-sky-600' : 'bg-blue-50 text-blue-600'}`}>{conversation.conversation_type === 'project' ? <Users size={19} /> : <UserRound size={19} />}{conversation.conversation_type === 'direct' && conversation.direct_peer_name && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-slate-300" />}</span>
                <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-ink">{name}</span><span className="shrink-0 text-[10px] text-slate-400">{relativeTime(conversation.last_message_at)}</span></span><span className="mt-1 flex items-center justify-between gap-2"><span className="truncate text-xs text-muted">{conversation.last_message_preview ?? (conversation.conversation_type === 'project' ? `${conversation.member_count} members` : 'Start a conversation')}</span>{conversation.unread_count > 0 && <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{conversation.unread_count > 9 ? '9+' : conversation.unread_count}</span>}</span></span>
              </button>
            </li>
          })}
        </ul> : <div className="p-4"><EmptyState title={query ? 'No matching conversations' : 'No conversations yet'} description={query ? 'Try another search.' : 'Start a direct message with a teammate or create a project group.'} /></div>}
      </aside>

      <section className={`min-w-0 flex-col ${selectedId ? 'flex' : 'hidden lg:flex'}`}>
        {selectedConversation ? <>
          <header className="flex min-h-[72px] items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button onClick={() => setSearchParams({}, { replace: true })} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden" aria-label="Back to conversations"><X size={17} /></button>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-pale text-brand">{selectedConversation.conversation_type === 'project' ? <Users size={19} /> : <UserRound size={19} />}</span>
              <div className="min-w-0"><h2 className="truncate text-sm font-bold text-ink">{selectedConversation.conversation_type === 'project' ? selectedConversation.conversation_name : selectedConversation.direct_peer_name ?? 'Direct message'}</h2><p className="mt-0.5 truncate text-xs text-muted">{members.length} members{onlineIds.length ? ` · ${onlineIds.length} online` : ''}</p></div>
            </div>
            {isProjectManager && <Button variant="secondary" className="px-3 py-2" onClick={() => setMemberDialogOpen(true)}><Users size={15} /><span className="hidden sm:inline">Members</span></Button>}
          </header>
          <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-6">
            {!messages.length ? <div className="flex h-full min-h-64 flex-col items-center justify-center text-center"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-pale text-brand"><MessageCircle size={25} /></span><h3 className="mt-4 font-bold text-ink">This is the beginning</h3><p className="mt-1 max-w-sm text-sm leading-6 text-muted">Send a message to start the conversation. Only current members can read it.</p></div> :
              messages.map((message) => {
                const own = message.sender_id === profile?.id
                const reply = messages.find((item) => item.id === message.reply_to_message_id)
                const senderName = message.sender?.full_name ?? members.find((member) => member.user_id === message.sender_id)?.full_name ?? (own ? profile?.full_name : null) ?? 'Team member'
                return <article key={message.id} className={`group flex items-end gap-2 ${own ? 'flex-row-reverse' : ''}`}>
                  {!own && <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-50 text-xs font-bold text-blue-700">{initials(senderName)}</span>}
                  <div className={`max-w-[88%] sm:max-w-[76%] ${own ? 'items-end' : 'items-start'} flex flex-col`}>
                    <span className="mb-1 px-1 text-[11px] font-semibold text-slate-500">{senderName}</span>
                    <div className={`rounded-2xl px-4 py-3 shadow-sm ${own ? 'rounded-br-md bg-brand text-white' : 'rounded-bl-md border border-slate-200/70 bg-white text-slate-700'}`}>
                      {reply && <div className={`mb-2 border-l-2 pl-2 text-xs ${own ? 'border-white/60 text-white/80' : 'border-brand/50 text-slate-500'}`}><span className="block font-semibold">{reply.sender_id === profile?.id ? 'You' : reply.sender?.full_name ?? 'Team member'}</span><span className="line-clamp-1">{reply.content}</span></div>}
                      <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                      {message.attachments.map((attachment) => <button key={attachment.id} onClick={() => void openAttachment(attachment)} className={`mt-2 flex w-full items-center gap-2 rounded-xl border p-2 text-left text-xs ${own ? 'border-white/20 bg-white/10 text-white hover:bg-white/15' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'}`}><Paperclip size={14} /><span className="min-w-0 flex-1 truncate">{attachment.file_name}</span><span>{(attachment.file_size / 1024 / 1024).toFixed(1)} MB</span></button>)}
                      <div className={`mt-2 flex items-center justify-between gap-4 text-[10px] ${own ? 'text-white/70' : 'text-slate-400'}`}><time>{new Date(message.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time><span>{message.updated_at !== message.created_at ? 'Edited' : own ? 'Sent' : ''}</span></div>
                    </div>
                    <div className={`mt-1 flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 ${own ? 'flex-row-reverse' : ''}`}>
                      <button aria-label="Reply to message" onClick={() => setReplyingTo(message)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand"><Reply size={14} /></button>
                      {reactionChoices.map((reaction) => <button key={reaction} aria-label={`React with ${reaction}`} onClick={() => void toggleReaction(message, reaction)} className={`rounded-lg px-1.5 py-1 text-xs hover:bg-slate-100 ${message.reactions.some((item) => item.user_id === profile?.id && item.reaction === reaction) ? 'bg-brand-pale' : ''}`}>{reaction}{message.reactions.filter((item) => item.reaction === reaction).length > 0 && <span className="ml-1 text-[10px] text-slate-500">{message.reactions.filter((item) => item.reaction === reaction).length}</span>}</button>)}
                      {own && <button aria-label="Edit message" title="Edit message" onClick={() => beginEditMessage(message)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-pale hover:text-brand"><Pencil size={14} /></button>}
                      {own && <button aria-label="Delete message" onClick={() => void deleteMessage(message)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={14} /></button>}
                    </div>
                  </div>
                </article>
              })}
            {otherTypingNames.length > 0 && <p className="px-2 text-xs italic text-muted">{otherTypingNames.join(', ')} {otherTypingNames.length === 1 ? 'is' : 'are'} typing…</p>}
            <div ref={endOfMessagesRef} />
          </div>
          <div className="border-t border-slate-200 bg-white p-4 sm:p-5">
            {editingMessage && <div className="mb-3 flex items-center justify-between rounded-xl bg-brand-pale/60 px-3 py-2 text-xs text-brand"><span>Editing your message</span><button type="button" aria-label="Cancel editing" onClick={cancelEditMessage} className="rounded p-1 hover:bg-brand/10"><X size={14} /></button></div>}
            {replyingTo && <div className="mb-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"><span className="min-w-0 truncate text-slate-600"><span className="font-semibold">Replying to {replyingTo.sender_id === profile?.id ? 'yourself' : replyingTo.sender?.full_name ?? 'team member'}: </span>{replyingTo.content}</span><button aria-label="Cancel reply" onClick={() => setReplyingTo(null)} className="ml-2 rounded p-1 text-slate-400 hover:text-ink"><X size={14} /></button></div>}
            {selectedFile && <div className="mb-3 flex items-center justify-between rounded-xl bg-brand-pale/60 px-3 py-2 text-xs text-brand"><span className="truncate">{selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(1)} MB</span><button onClick={() => setSelectedFile(null)} aria-label="Remove attachment" className="ml-2 rounded p-1 hover:bg-brand/10"><X size={14} /></button></div>}
            {showMentionPicker && <div className="mb-3 flex max-h-32 flex-wrap gap-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm">{members.filter((member) => member.user_id !== profile?.id).map((member) => <button key={member.user_id} onClick={() => insertMention(member)} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-brand-pale hover:text-brand">@{member.full_name}</button>)}</div>}
            <form onSubmit={(event) => void sendMessage(event)} className="flex items-end gap-2">
              {!editingMessage && <><input id="chat-file" type="file" className="hidden" onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} />
              <label htmlFor="chat-file" aria-label="Attach a file" className="mb-1 cursor-pointer rounded-xl p-2.5 text-slate-400 hover:bg-slate-100 hover:text-brand"><Paperclip size={18} /></label>
              <button type="button" aria-label="Mention a teammate" onClick={() => setShowMentionPicker((current) => !current)} className="mb-1 rounded-xl p-2.5 text-slate-400 hover:bg-slate-100 hover:text-brand"><AtSign size={17} /></button></>}
              <label className="sr-only" htmlFor="chat-message">Message</label>
              <textarea id="chat-message" rows={1} maxLength={4000} value={draft} onChange={(event) => { setDraft(event.target.value); if (!editingMessage) sendTyping() }} onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} placeholder={editingMessage ? 'Edit your message…' : 'Write a message…'} className={`${inputClass} max-h-32 min-h-11 resize-y`} />
              <Button type="submit" className="mb-0.5 h-10 w-10 shrink-0 px-0" disabled={busy || (!draft.trim() && !selectedFile)} aria-label={editingMessage ? 'Save edited message' : 'Send message'}>{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}</Button>
            </form>
            <p className="mt-2 pl-1 text-[10px] text-slate-400">Enter to send · Shift+Enter for a new line · files up to 10 MB</p>
          </div>
        </> : <div className="flex min-h-[55vh] flex-col items-center justify-center p-8 text-center"><span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-pale text-brand"><MessageCircle size={27} /></span><h2 className="mt-5 text-lg font-bold text-ink">Your team, in sync</h2><p className="mt-2 max-w-md text-sm leading-6 text-muted">Select a conversation or start a private message with a teammate. Project groups are visible to their members only.</p><Button className="mt-5" onClick={() => void openNewChat()}><Plus size={16} /> New conversation</Button></div>}
      </section>
    </div>

    {newChatOpen && <Modal title="Start a conversation" onClose={() => setNewChatOpen(false)}>
      <form className="space-y-4" onSubmit={(event) => void createConversation(event)}>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button type="button" onClick={() => setNewChatType('direct')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${newChatType === 'direct' ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}>Direct message</button>
          <button type="button" onClick={() => setNewChatType('project')} disabled={!canManageProjects} className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${newChatType === 'project' ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}>Project group</button>
        </div>
        {newChatType === 'direct' ? <Field label="Select a teammate"><select required className={inputClass} value={groupMemberIds[0] ?? ''} onChange={(event) => setGroupMemberIds(event.target.value ? [event.target.value] : [])}><option value="">Choose a teammate</option>{candidates.map((candidate) => <option key={candidate.user_id} value={candidate.user_id}>{candidate.full_name} · {candidate.role}</option>)}</select></Field> : <>
          <Field label="Project"><select required className={inputClass} value={projectId} onChange={(event) => { setProjectId(event.target.value); setGroupMemberIds([]) }}><option value="">Choose a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></Field>
          <Field label="Group name"><input required maxLength={120} className={inputClass} value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="e.g. Website launch" /></Field>
          <Field label="Add project members"><div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">{projectCandidates.filter((candidate) => candidate.user_id !== profile?.id).map((candidate) => <label key={candidate.user_id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"><input type="checkbox" checked={groupMemberIds.includes(candidate.user_id)} onChange={(event) => setGroupMemberIds((current) => event.target.checked ? [...current, candidate.user_id] : current.filter((id) => id !== candidate.user_id))} />{candidate.full_name}<span className="ml-auto text-xs text-muted">{candidate.role}</span></label>)}</div></Field>
        </>}
        {error && <ErrorBanner message={error} />}
        <Button type="submit" className="w-full" disabled={busy || (newChatType === 'direct' ? !groupMemberIds[0] : !projectId || !groupName.trim() || !groupMemberIds.length)}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />} Create conversation</Button>
      </form>
    </Modal>}

    {memberDialogOpen && selectedConversation && <Modal title="Manage project group" onClose={() => setMemberDialogOpen(false)}>
      <div className="space-y-5">
        <div><p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Current members</p><ul className="max-h-56 space-y-1 overflow-y-auto">{members.map((member) => <li key={member.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-blue-50 text-[10px] font-bold text-blue-700">{initials(member.full_name)}</span><span className="min-w-0 flex-1 truncate text-sm font-medium">{member.full_name}{member.user_id === selectedConversation.created_by && <span className="ml-2 text-xs text-muted">Creator</span>}</span>{member.user_id !== profile?.id && <button onClick={() => void manageMember(member.user_id, false)} aria-label={`Remove ${member.full_name}`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><X size={14} /></button>}</li>)}</ul></div>
        <Field label="Add a project member"><div className="flex gap-2"><select className={inputClass} value={memberToAdd} onChange={(event) => setMemberToAdd(event.target.value)}><option value="">Choose a member</option>{projectCandidates.filter((candidate) => !members.some((member) => member.user_id === candidate.user_id)).map((candidate) => <option key={candidate.user_id} value={candidate.user_id}>{candidate.full_name}</option>)}</select><Button type="button" disabled={!memberToAdd} onClick={() => void manageMember(memberToAdd, true)}><Plus size={16} /> Add</Button></div></Field>
      </div>
    </Modal>}
  </div>
}
