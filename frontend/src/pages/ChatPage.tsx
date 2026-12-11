import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  AtSign,
  Hash,
  LoaderCircle,
  MessageCircle,
  Paperclip,
  Pencil,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { Button, EmptyState, ErrorBanner, Field, inputClass, Loading, Modal } from '../components/ui'
import { useAuth } from '../contexts/useAuth'
import { hasPermission, normalizeRole } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import {
  changeProjectChatMember,
  createChatAttachmentUrl,
  deleteChatMessage,
  deleteProjectConversation,
  editChatMessage,
  getProjectConversationAttachmentPaths,
  hideDirectConversationForSelf,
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
  type DeletableChatConversation,
} from '../services/chatService'

const reactionChoices = ['👍', '❤️', '🎉']
const composerEmojis = ['👍', '🎉', '🚀', '✅', '💡', '❤️', '👀', '🙌']

function initials(name: string | null | undefined) {
  return (
    (name ?? '')
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase() || 'U'
  )
}

function relativeTime(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function formatRoleBadge(rawRole: string | undefined) {
  if (!rawRole) return null
  const normalized = rawRole.trim().toLowerCase()
  if (normalized === 'admin' || normalized === 'administrator') {
    return {
      label: 'Admin',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
    }
  }
  if (normalized === 'manager' || normalized === 'project manager') {
    return {
      label: 'PM',
      className: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200',
    }
  }
  if (normalized === 'developer' || normalized === 'teammate') {
    return {
      label: 'Developer',
      className: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300',
    }
  }
  return {
    label: rawRole,
    className: 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-200',
  }
}

export function ChatPage() {
  const { profile } = useAuth()
  const profileId = profile?.id
  const [searchParams, setSearchParams] = useSearchParams()
  const canManageProjects = hasPermission(profile, 'tasks.manage')
  const [conversations, setConversations] = useState<ChatConversation[]>([])
  const [deletableConversations, setDeletableConversations] = useState<DeletableChatConversation[]>([])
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
  const [groupManagementOpen, setGroupManagementOpen] = useState(false)
  const [deleteGroupOpen, setDeleteGroupOpen] = useState(false)
  const [groupDeleteTarget, setGroupDeleteTarget] = useState<DeletableChatConversation | null>(null)
  const [deletingGroup, setDeletingGroup] = useState(false)
  const [hideDirectOpen, setHideDirectOpen] = useState(false)
  const [hidingDirect, setHidingDirect] = useState(false)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [showMentionPicker, setShowMentionPicker] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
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
    setDeletableConversations(workspace.deletableConversations)
    setProjects(workspace.projects)
  }, [])

  const markConversationNotificationsRead = useCallback(
    async (conversationId: string) => {
      if (!profileId) return
      try {
        const { error: updateError } = await supabase
          .from('notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('recipient_id', profileId)
          .eq('conversation_id', conversationId)
          .in('notification_type', ['chat_message', 'chat_mention', 'chat_reply', 'group_invite'])
          .is('read_at', null)
        if (updateError) setError(`Unable to mark chat notifications as read: ${updateError.message}`)
      } catch (updateError) {
        setError(
          updateError instanceof Error
            ? `Unable to mark chat notifications as read: ${updateError.message}`
            : 'Unable to mark chat notifications as read.',
        )
      }
    },
    [profileId],
  )

  const loadConversationDetails = useCallback(
    async (conversationId: string) => {
      const requestId = ++detailRequest.current
      if (!profileId) throw new Error('Your TeamFlow profile is unavailable.')
      const detail = await loadChatConversation(conversationId, profileId)
      if (requestId !== detailRequest.current) return
      setMessages(detail.messages)
      setMembers(detail.members)
      setConversations((current) =>
        current.map((conversation) =>
          conversation.conversation_id === conversationId
            ? { ...conversation, last_read_at: detail.readAt, unread_count: 0 }
            : conversation,
        ),
      )
      void markConversationNotificationsRead(conversationId)
    },
    [markConversationNotificationsRead, profileId],
  )

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react/set-state-in-effect -- State is updated after the conversation request completes.
    void loadConversations()
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load conversations.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [loadConversations])

  useEffect(() => {
    if (!selectedId) {
      return
    }
    let active = true
    void loadConversationDetails(selectedId).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load this conversation.')
    })
    return () => {
      active = false
    }
  }, [loadConversationDetails, selectedId])

  useEffect(() => {
    if (!selectedId || !profileId) return
    let active = true
    const remoteTimers = remoteTypingTimers.current
    const channel = supabase
      .channel(`teamflow-chat:${selectedId}`, {
        config: { private: true, presence: { key: profileId }, broadcast: { self: false } },
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
          filter: `conversation_id=eq.${selectedId}`,
        },
        () => {
          void Promise.all([loadConversationDetails(selectedId), loadConversations()]).catch((loadError: unknown) => {
            if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to refresh chat.')
          })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'chat_conversations',
          filter: `id=eq.${selectedId}`,
        },
        () => {
          if (!active) return
          setConversations((current) => current.filter((conversation) => conversation.conversation_id !== selectedId))
          setDeletableConversations((current) => current.filter((conversation) => conversation.conversation_id !== selectedId))
          setMessages([])
          setMembers([])
          setSearchParams({}, { replace: true })
          setNotice('This group conversation was deleted.')
        },
      )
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
          remoteTimers.set(
            typingUserId,
            window.setTimeout(() => {
              setTypingIds((current) => current.filter((id) => id !== typingUserId))
              remoteTimers.delete(typingUserId)
            }, 3000),
          )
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
  }, [loadConversationDetails, loadConversations, profileId, selectedId, setSearchParams])

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const selectConversation = (conversationId: string) => {
    setSearchParams({ conversation: conversationId })
    setError('')
    setMessages([])
    setMembers([])
    setDraft('')
    setReplyingTo(null)
    setEditingMessage(null)
    setShowEmojiPicker(false)
    setShowMentionPicker(false)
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
    if (!memberDialogOpen || !selectedConversation?.project_id) return
    let active = true
    void listProjectChatCandidates(selectedConversation.project_id)
      .then((data) => {
        if (active) setProjectCandidates(data)
      })
      .catch((candidateError: unknown) => {
        if (active) setError(candidateError instanceof Error ? candidateError.message : 'Unable to load project members.')
      })
    return () => {
      active = false
    }
  }, [memberDialogOpen, selectedConversation?.project_id])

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
    return () => {
      active = false
    }
  }, [newChatOpen, newChatType, projectId])

  const createConversation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const conversationId =
        newChatType === 'direct'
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
      setShowEmojiPicker(false)
      setShowMentionPicker(false)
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

  const confirmDeleteGroupConversation = async () => {
    if (!groupDeleteTarget) return
    const target = groupDeleteTarget
    setDeletingGroup(true)
    setError('')
    setNotice('')
    try {
      const attachmentPaths = await getProjectConversationAttachmentPaths(target.conversation_id)
      if (attachmentPaths.length) {
        const { error: storageError } = await supabase.storage.from('chat-attachments').remove(attachmentPaths)
        if (storageError) throw storageError
      }
      await deleteProjectConversation(target.conversation_id)
      setConversations((current) => current.filter((conversation) => conversation.conversation_id !== target.conversation_id))
      setDeletableConversations((current) => current.filter((conversation) => conversation.conversation_id !== target.conversation_id))
      if (selectedId === target.conversation_id) {
        setMessages([])
        setMembers([])
        setDraft('')
        setReplyingTo(null)
        setEditingMessage(null)
        setSearchParams({}, { replace: true })
      }
      setDeleteGroupOpen(false)
      setGroupManagementOpen(false)
      setGroupDeleteTarget(null)
      setNotice('Group conversation and its chat history were permanently deleted.')
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the group conversation.')
      setDeleteGroupOpen(false)
      setGroupDeleteTarget(null)
    } finally {
      setDeletingGroup(false)
    }
  }

  const confirmHideDirectConversation = async () => {
    if (!selectedConversation || selectedConversation.conversation_type !== 'direct') return
    const conversationId = selectedConversation.conversation_id
    setHidingDirect(true)
    setError('')
    setNotice('')
    try {
      await hideDirectConversationForSelf(conversationId)
      setConversations((current) => current.filter((conversation) => conversation.conversation_id !== conversationId))
      setMessages([])
      setMembers([])
      setDraft('')
      setReplyingTo(null)
      setEditingMessage(null)
      setSearchParams({}, { replace: true })
      setHideDirectOpen(false)
      setNotice('Direct conversation deleted for you. The other participant still has the conversation and history.')
    } catch (hideError) {
      setError(hideError instanceof Error ? hideError.message : 'Unable to delete the direct conversation for you.')
      setHideDirectOpen(false)
    } finally {
      setHidingDirect(false)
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

  const insertEmoji = (emoji: string) => {
    setDraft((current) => `${current}${emoji}`)
    setShowEmojiPicker(false)
  }

  const visibleConversations = useMemo(
    () =>
      conversations.filter((conversation) => {
        const label =
          conversation.conversation_type === 'project'
            ? conversation.conversation_name ?? ''
            : conversation.direct_peer_name ?? 'Direct message'
        return `${label} ${conversation.last_message_preview ?? ''}`.toLowerCase().includes(query.toLowerCase())
      }),
    [conversations, query],
  )

  const projectThreads = useMemo(
    () => visibleConversations.filter((conversation) => conversation.conversation_type === 'project'),
    [visibleConversations],
  )
  const directThreads = useMemo(
    () => visibleConversations.filter((conversation) => conversation.conversation_type === 'direct'),
    [visibleConversations],
  )

  const isProjectManager = selectedConversation?.conversation_type === 'project' && canManageProjects
  const canDeleteSelectedGroup =
    selectedConversation?.conversation_type === 'project' &&
    (normalizeRole(profile?.role) === 'admin' || selectedConversation.created_by === profileId)
  const hasUnlistedDeletableGroups = deletableConversations.some(
    (conversation) => !conversations.some((listedConversation) => listedConversation.conversation_id === conversation.conversation_id),
  )
  const otherTypingNames = typingIds
    .map((id) => members.find((member) => member.user_id === id)?.full_name)
    .filter((name): name is string => Boolean(name))

  if (loading) return <Loading label="Loading team chat…" />

  const renderConversationRow = (conversation: ChatConversation) => {
    const isProject = conversation.conversation_type === 'project'
    const name = isProject ? conversation.conversation_name ?? 'Project group' : conversation.direct_peer_name ?? 'Direct message'
    const isSelected = selectedId === conversation.conversation_id
    const isPeerOnline = isSelected && onlineIds.some((id) => id !== profileId)

    return (
      <li key={conversation.conversation_id}>
        <button
          onClick={() => selectConversation(conversation.conversation_id)}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
            isSelected
              ? 'bg-indigo-50/90 text-slate-900 dark:text-white ring-1 ring-inset ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-white dark:ring-indigo-800/70'
              : 'hover:bg-slate-50 dark:hover:bg-white/[0.05]'
          }`}
        >
          <span
            className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
              isProject
                ? 'border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 bg-slate-100 text-slate-900 dark:text-white dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200'
            }`}
          >
            {isProject ? <Hash size={17} /> : <span className="text-xs font-bold">{initials(name)}</span>}
            <span
              aria-hidden="true"
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-white/[0.08] ${
                isPeerOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            />
          </span>

          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{name}</span>
              <span className="shrink-0 text-[10px] font-medium text-slate-400">{relativeTime(conversation.last_message_at)}</span>
            </span>
            <span className="mt-0.5 flex items-center justify-between gap-2">
              <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                {conversation.last_message_preview ??
                  (isProject ? `${conversation.member_count} members` : 'Start a conversation')}
              </span>
              {conversation.unread_count > 0 && (
                <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#0F172A] px-1.5 text-[10px] font-bold text-white dark:bg-indigo-600">
                  {conversation.unread_count > 9 ? '9+' : conversation.unread_count}
                </span>
              )}
            </span>
          </span>
        </button>
      </li>
    )
  }

  return (
    <div className="flex h-[calc(100vh-7.25rem)] flex-col gap-5 overflow-hidden sm:h-[calc(100vh-8.25rem)]">
      {/* Header */}
      <div className="flex shrink-0 flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.7rem] font-semibold leading-8 tracking-[-.03em] text-slate-900 dark:text-white">
            Team chat
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Private messages and project channels, secured by workspace membership.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {(normalizeRole(profile?.role) === 'admin' || hasUnlistedDeletableGroups) && (
            <Button variant="secondary" onClick={() => setGroupManagementOpen(true)}>
              <Users size={15} /> Manage groups
            </Button>
          )}
          <button
            type="button"
            onClick={() => void openNewChat()}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#172b43]/25 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
          >
            <Plus size={16} strokeWidth={2.4} /> New conversation
          </button>
        </div>
      </div>

      {error && (
        <div className="shrink-0">
          <ErrorBanner message={error} />
        </div>
      )}
      {notice && (
        <div role="status" className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {notice}
        </div>
      )}
      {channelError && (
        <p role="status" className="shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          {channelError}
        </p>
      )}

      {/* Two-pane Slack/Linear Workspace Chat */}
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
        {/* Left Sidebar */}
        <aside
          className={`min-h-0 flex-col border-slate-200/80 bg-white lg:w-[320px] lg:shrink-0 lg:border-r dark:border-white/[0.08] dark:bg-[#0A0A0D] ${
            selectedId ? 'hidden lg:flex' : 'flex w-full'
          }`}
        >
          <div className="shrink-0 border-b border-slate-200/80 p-4 dark:border-white/[0.08]">
            <div className="mb-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">Channels & DMs</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{conversations.length} active threads</p>
              </div>
              <button
                onClick={() => void openNewChat()}
                aria-label="Start a conversation"
                className="grid h-8 w-8 place-items-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-900 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-200 dark:hover:border-white/[0.18] dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className={`${inputClass} py-2 pl-9 text-xs`}
                placeholder="Search channels or teammates…"
              />
            </div>
          </div>

          {visibleConversations.length ? (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2.5">
              {projectThreads.length > 0 && (
                <div>
                  <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Project Channels
                  </p>
                  <ul className="space-y-1">{projectThreads.map(renderConversationRow)}</ul>
                </div>
              )}
              {directThreads.length > 0 && (
                <div>
                  <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Direct Messages
                  </p>
                  <ul className="space-y-1">{directThreads.map(renderConversationRow)}</ul>
                </div>
              )}
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <EmptyState
                title={query ? 'No matching conversations' : 'No conversations yet'}
                description={query ? 'Try another search.' : 'Start a direct message with a teammate or create a project channel.'}
              />
            </div>
          )}
        </aside>

        {/* Main Chat Area */}
        <section className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white dark:bg-[#0A0A0D] ${selectedId ? 'flex' : 'hidden lg:flex'}`}>
          {selectedConversation ? (
            <>
              {/* Channel Header */}
              <header className="flex min-h-[72px] shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6 dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    onClick={() => setSearchParams({}, { replace: true })}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden"
                    aria-label="Back to conversations"
                  >
                    <X size={17} />
                  </button>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {selectedConversation.conversation_type === 'project' ? <Hash size={18} /> : <UserRound size={18} />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {selectedConversation.conversation_type === 'project'
                          ? selectedConversation.conversation_name
                          : selectedConversation.direct_peer_name ?? 'Direct message'}
                      </h2>
                      {onlineIds.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {onlineIds.length} online
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {members.length} {members.length === 1 ? 'member' : 'members'} ·{' '}
                      {selectedConversation.conversation_type === 'project' ? 'Project channel' : 'Direct message'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isProjectManager && (
                    <Button variant="secondary" className="px-3 py-2 text-xs" onClick={() => setMemberDialogOpen(true)}>
                      <Users size={14} />
                      <span className="hidden sm:inline">Members</span>
                    </Button>
                  )}
                  {canDeleteSelectedGroup && (
                    <Button
                      variant="danger"
                      className="px-3 py-2 text-xs"
                      onClick={() => {
                        setGroupDeleteTarget({
                          conversation_id: selectedConversation.conversation_id,
                          conversation_name: selectedConversation.conversation_name ?? 'Project group',
                          created_by: selectedConversation.created_by,
                        })
                        setDeleteGroupOpen(true)
                      }}
                      aria-label="Delete group conversation"
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">Delete group</span>
                    </Button>
                  )}
                  {selectedConversation.conversation_type === 'direct' && (
                    <Button
                      variant="danger"
                      className="px-3 py-2 text-xs"
                      onClick={() => setHideDirectOpen(true)}
                      aria-label="Delete direct conversation for me"
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">Delete for me</span>
                    </Button>
                  )}
                </div>
              </header>

              {/* Messages Feed */}
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-50/70 p-4 sm:p-6 dark:bg-[#0A0A0D]">
                {!messages.length ? (
                  <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                      <MessageCircle size={24} />
                    </span>
                    <h3 className="mt-4 font-bold text-slate-900 dark:text-white">This is the beginning</h3>
                    <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
                      Send a message to start the conversation. Only current members can read it.
                    </p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const prevMessage = index > 0 ? messages[index - 1] : null
                    const isGrouped =
                      prevMessage !== null &&
                      prevMessage.sender_id === message.sender_id &&
                      new Date(message.created_at).getTime() - new Date(prevMessage.created_at).getTime() < 5 * 60 * 1000

                    const own = message.sender_id === profile?.id
                    const reply = messages.find((item) => item.id === message.reply_to_message_id)
                    const memberRecord = members.find((member) => member.user_id === message.sender_id)
                    const senderName =
                      message.sender?.full_name ?? memberRecord?.full_name ?? (own ? profile?.full_name : null) ?? 'Team member'
                    const roleBadge = formatRoleBadge(memberRecord?.role ?? (own ? profile?.role : undefined))

                    return (
                      <article
                        key={message.id}
                        className={`group flex items-end gap-2.5 ${own ? 'flex-row-reverse' : ''} ${isGrouped ? 'pt-0.5' : 'pt-3'}`}
                      >
                        {!own &&
                          (isGrouped ? (
                            <span aria-hidden="true" className="w-8 shrink-0" />
                          ) : (
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-xs font-bold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                              {initials(senderName)}
                            </span>
                          ))}

                        <div className={`max-w-[88%] sm:max-w-[75%] ${own ? 'items-end' : 'items-start'} flex flex-col`}>
                          {!isGrouped && (
                            <div className={`mb-1 flex items-center gap-1.5 px-1 ${own ? 'flex-row-reverse' : ''}`}>
                              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{senderName}</span>
                              {roleBadge && (
                                <span
                                  className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold leading-none ${roleBadge.className}`}
                                >
                                  {roleBadge.label}
                                </span>
                              )}
                            </div>
                          )}

                          <div
                            className={`rounded-2xl px-4 py-2.5 shadow-xs ${
                              own
                                ? 'rounded-br-md bg-[#0F172A] text-white dark:bg-indigo-600'
                                : 'rounded-bl-md border border-slate-200/80 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-slate-200'
                            }`}
                          >
                            {reply && (
                              <div
                                className={`mb-2 border-l-2 pl-2 text-xs ${
                                  own ? 'border-white/50 text-white/80' : 'border-indigo-400 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <span className="block font-semibold">
                                  {reply.sender_id === profile?.id ? 'You' : reply.sender?.full_name ?? 'Team member'}
                                </span>
                                <span className="line-clamp-1">{reply.content}</span>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>

                            {message.attachments.map((attachment) => (
                              <button
                                key={attachment.id}
                                onClick={() => void openAttachment(attachment)}
                                className={`mt-2 flex w-full items-center gap-2 rounded-xl border p-2 text-left text-xs ${
                                  own
                                    ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300'
                                }`}
                              >
                                <Paperclip size={14} />
                                <span className="min-w-0 flex-1 truncate">{attachment.file_name}</span>
                                <span>{(attachment.file_size / 1024 / 1024).toFixed(1)} MB</span>
                              </button>
                            ))}

                            <div className={`mt-1.5 flex items-center justify-between gap-4 text-[10px] ${own ? 'text-white/70' : 'text-slate-400'}`}>
                              <time>{new Date(message.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
                              <span>{message.updated_at !== message.created_at ? 'Edited' : own ? 'Sent' : ''}</span>
                            </div>
                          </div>

                          <div
                            className={`mt-1 flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 ${
                              own ? 'flex-row-reverse' : ''
                            }`}
                          >
                            <button
                              aria-label="Reply to message"
                              onClick={() => setReplyingTo(message)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-white/[0.08] dark:hover:text-white"
                            >
                              <Reply size={14} />
                            </button>
                            {reactionChoices.map((reaction) => (
                              <button
                                key={reaction}
                                aria-label={`React with ${reaction}`}
                                onClick={() => void toggleReaction(message, reaction)}
                                className={`rounded-lg px-1.5 py-1 text-xs hover:bg-slate-200/70 dark:hover:bg-white/[0.08] ${
                                  message.reactions.some((item) => item.user_id === profile?.id && item.reaction === reaction)
                                    ? 'bg-indigo-50 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:ring-indigo-800'
                                    : ''
                                }`}
                              >
                                {reaction}
                                {message.reactions.filter((item) => item.reaction === reaction).length > 0 && (
                                  <span className="ml-1 text-[10px] text-slate-500">
                                    {message.reactions.filter((item) => item.reaction === reaction).length}
                                  </span>
                                )}
                              </button>
                            ))}
                            {own && (
                              <button
                                aria-label="Edit message"
                                title="Edit message"
                                onClick={() => beginEditMessage(message)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                              >
                                <Pencil size={14} />
                              </button>
                            )}
                            {own && (
                              <button
                                aria-label="Delete message"
                                onClick={() => void deleteMessage(message)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    )
                  })
                )}

                {otherTypingNames.length > 0 && (
                  <p className="px-2 text-xs italic text-slate-500">
                    {otherTypingNames.join(', ')} {otherTypingNames.length === 1 ? 'is' : 'are'} typing…
                  </p>
                )}
                <div ref={endOfMessagesRef} />
              </div>

              {/* Floating Modern Message Composer */}
              <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/40 p-3.5 sm:p-4 dark:border-white/[0.08] dark:bg-[#0E0E12]">
                {editingMessage && (
                  <div className="mb-2.5 flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700">
                    <span>Editing your message</span>
                    <button type="button" aria-label="Cancel editing" onClick={cancelEditMessage} className="rounded p-1 hover:bg-indigo-100">
                      <X size={14} />
                    </button>
                  </div>
                )}
                {replyingTo && (
                  <div className="mb-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                    <span className="min-w-0 truncate text-slate-600">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Replying to {replyingTo.sender_id === profile?.id ? 'yourself' : replyingTo.sender?.full_name ?? 'team member'}:{' '}
                      </span>
                      {replyingTo.content}
                    </span>
                    <button aria-label="Cancel reply" onClick={() => setReplyingTo(null)} className="ml-2 rounded p-1 text-slate-400 hover:text-ink">
                      <X size={14} />
                    </button>
                  </div>
                )}
                {selectedFile && (
                  <div className="mb-2.5 flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700">
                    <span className="truncate">
                      {selectedFile.name} · {(selectedFile.size / 1024 / 1024).toFixed(1)} MB
                    </span>
                    <button onClick={() => setSelectedFile(null)} aria-label="Remove attachment" className="ml-2 rounded p-1 hover:bg-indigo-100">
                      <X size={14} />
                    </button>
                  </div>
                )}
                {showMentionPicker && (
                  <div className="mb-2.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                    {members
                      .filter((member) => member.user_id !== profile?.id)
                      .map((member) => (
                        <button
                          key={member.user_id}
                          type="button"
                          onClick={() => insertMention(member)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          @{member.full_name}
                        </button>
                      ))}
                  </div>
                )}
                {showEmojiPicker && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-white/[0.08] dark:bg-[#0A0A0D]">
                    {composerEmojis.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => insertEmoji(emoji)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-base transition hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(event) => void sendMessage(event)}
                  className="flex items-end gap-2 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-sm transition focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-500/15 dark:border-white/[0.08] dark:bg-[#0A0A0D]"
                >
                  {!editingMessage && (
                    <div className="flex items-center gap-0.5 pb-0.5">
                      <input
                        id="chat-file"
                        type="file"
                        className="hidden"
                        onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                      />
                      <label
                        htmlFor="chat-file"
                        aria-label="Attach a file"
                        title="Attach a file"
                        className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/[0.05]"
                      >
                        <Paperclip size={17} />
                      </label>
                      <button
                        type="button"
                        aria-label="Insert emoji"
                        title="Insert emoji"
                        onClick={() => {
                          setShowEmojiPicker((current) => !current)
                          setShowMentionPicker(false)
                        }}
                        className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/[0.05]"
                      >
                        <Smile size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label="Mention a teammate"
                        title="Mention teammate"
                        onClick={() => {
                          setShowMentionPicker((current) => !current)
                          setShowEmojiPicker(false)
                        }}
                        className="grid h-9 w-9 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/[0.05]"
                      >
                        <AtSign size={16} />
                      </button>
                    </div>
                  )}

                  <label className="sr-only" htmlFor="chat-message">
                    Message
                  </label>
                  <textarea
                    id="chat-message"
                    rows={1}
                    maxLength={4000}
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      if (!editingMessage) sendTyping()
                    }}
                    onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                        event.currentTarget.form?.requestSubmit()
                      }
                    }}
                    placeholder={editingMessage ? 'Edit your message…' : 'Write a message…'}
                    className="max-h-32 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400 dark:text-white"
                  />

                  <button
                    type="submit"
                    disabled={busy || (!draft.trim() && !selectedFile)}
                    aria-label={editingMessage ? 'Save edited message' : 'Send message'}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
                  >
                    {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
                    <span className="hidden sm:inline">{editingMessage ? 'Save' : 'Send'}</span>
                  </button>
                </form>

                <p className="mt-2 px-1 text-[10px] text-slate-400">Enter to send · Shift+Enter for a new line · files up to 10 MB</p>
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto p-8 text-center">
              <span className="grid h-16 w-16 place-items-center rounded-2xl border border-indigo-100 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                <MessageCircle size={27} />
              </span>
              <h2 className="mt-5 text-lg font-bold text-slate-900 dark:text-white">Your team, in sync</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
                Select a conversation or start a private message with a teammate. Project channels are visible to their members only.
              </p>
              <button
                type="button"
                onClick={() => void openNewChat()}
                className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200"
              >
                <Plus size={16} /> New conversation
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Existing Modals */}
      {newChatOpen && (
        <Modal title="Start a conversation" onClose={() => setNewChatOpen(false)}>
          <form className="space-y-4" onSubmit={(event) => void createConversation(event)}>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-[#0E0E12]">
              <button
                type="button"
                onClick={() => setNewChatType('direct')}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                  newChatType === 'direct'
                    ? 'bg-white text-brand shadow-sm dark:bg-white/[0.08] dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Direct message
              </button>
              <button
                type="button"
                onClick={() => setNewChatType('project')}
                disabled={!canManageProjects}
                className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                  newChatType === 'project'
                    ? 'bg-white text-brand shadow-sm dark:bg-white/[0.08] dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Project group
              </button>
            </div>
            {newChatType === 'direct' ? (
              <Field label="Select a teammate">
                <select
                  required
                  className={inputClass}
                  value={groupMemberIds[0] ?? ''}
                  onChange={(event) => setGroupMemberIds(event.target.value ? [event.target.value] : [])}
                >
                  <option value="">Choose a teammate</option>
                  {candidates.map((candidate) => (
                    <option key={candidate.user_id} value={candidate.user_id}>
                      {candidate.full_name} · {candidate.role}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <>
                <Field label="Project">
                  <select
                    required
                    className={inputClass}
                    value={projectId}
                    onChange={(event) => {
                      setProjectId(event.target.value)
                      setGroupMemberIds([])
                    }}
                  >
                    <option value="">Choose a project</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.project_name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Group name">
                  <input
                    required
                    maxLength={120}
                    className={inputClass}
                    value={groupName}
                    onChange={(event) => setGroupName(event.target.value)}
                    placeholder="e.g. Website launch"
                  />
                </Field>
                <Field label="Add project members">
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                    {projectCandidates
                      .filter((candidate) => candidate.user_id !== profile?.id)
                      .map((candidate) => (
                        <label key={candidate.user_id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={groupMemberIds.includes(candidate.user_id)}
                            onChange={(event) =>
                              setGroupMemberIds((current) =>
                                event.target.checked ? [...current, candidate.user_id] : current.filter((id) => id !== candidate.user_id),
                              )
                            }
                          />
                          {candidate.full_name}
                          <span className="ml-auto text-xs text-muted">{candidate.role}</span>
                        </label>
                      ))}
                  </div>
                </Field>
              </>
            )}
            {error && <ErrorBanner message={error} />}
            <Button
              type="submit"
              className="w-full"
              disabled={busy || (newChatType === 'direct' ? !groupMemberIds[0] : !projectId || !groupName.trim() || !groupMemberIds.length)}
            >
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />} Create conversation
            </Button>
          </form>
        </Modal>
      )}

      {memberDialogOpen && selectedConversation && (
        <Modal title="Manage project group" onClose={() => setMemberDialogOpen(false)}>
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Current members</p>
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {members.map((member) => (
                  <li key={member.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-blue-50 text-[10px] font-bold text-blue-700">
                      {initials(member.full_name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {member.full_name}
                      {member.user_id === selectedConversation.created_by && <span className="ml-2 text-xs text-muted">Creator</span>}
                    </span>
                    {member.user_id !== profile?.id && (
                      <button
                        onClick={() => void manageMember(member.user_id, false)}
                        aria-label={`Remove ${member.full_name}`}
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <Field label="Add a project member">
              <div className="flex gap-2">
                <select className={inputClass} value={memberToAdd} onChange={(event) => setMemberToAdd(event.target.value)}>
                  <option value="">Choose a member</option>
                  {projectCandidates
                    .filter((candidate) => !members.some((member) => member.user_id === candidate.user_id))
                    .map((candidate) => (
                      <option key={candidate.user_id} value={candidate.user_id}>
                        {candidate.full_name}
                      </option>
                    ))}
                </select>
                <Button type="button" disabled={!memberToAdd} onClick={() => void manageMember(memberToAdd, true)}>
                  <Plus size={16} /> Add
                </Button>
              </div>
            </Field>
          </div>
        </Modal>
      )}

      {groupManagementOpen && (
        <Modal title="Manage group conversations" onClose={() => setGroupManagementOpen(false)}>
          {deletableConversations.length ? (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {deletableConversations.map((conversation) => (
                <li key={conversation.conversation_id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{conversation.conversation_name}</span>
                  <span className="text-xs text-muted">{conversation.created_by === profileId ? 'Creator' : 'Admin'}</span>
                  <Button
                    type="button"
                    variant="danger"
                    className="px-3 py-2"
                    onClick={() => {
                      setGroupDeleteTarget(conversation)
                      setGroupManagementOpen(false)
                      setDeleteGroupOpen(true)
                    }}
                    aria-label={`Delete ${conversation.conversation_name}`}
                  >
                    <Trash2 size={15} />
                    <span className="hidden sm:inline">Delete</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No group conversations are available to manage.</p>
          )}
        </Modal>
      )}

      {hideDirectOpen && selectedConversation?.conversation_type === 'direct' && (
        <Modal
          title="Delete direct conversation for you?"
          onClose={() => {
            if (!hidingDirect) setHideDirectOpen(false)
          }}
        >
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">
              This removes the conversation from your list. The other participant will keep the conversation and its message history.
            </p>
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              This does not delete the conversation for the other person. You can start a new chat with them later.
            </p>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={hidingDirect} onClick={() => setHideDirectOpen(false)}>
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={hidingDirect} onClick={() => void confirmHideDirectConversation()}>
                {hidingDirect ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={15} />}Delete for me
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {deleteGroupOpen && groupDeleteTarget && (
        <Modal
          title="Delete group conversation?"
          onClose={() => {
            if (!deletingGroup) setDeleteGroupOpen(false)
          }}
        >
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">
              Permanently delete <span className="font-semibold text-ink">{groupDeleteTarget.conversation_name}</span> and its entire chat
              history for every member?
            </p>
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
              This deletion is permanent and cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={deletingGroup} onClick={() => setDeleteGroupOpen(false)}>
                Cancel
              </Button>
              <Button type="button" variant="danger" disabled={deletingGroup} onClick={() => void confirmDeleteGroupConversation()}>
                {deletingGroup ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={15} />}Delete permanently
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
