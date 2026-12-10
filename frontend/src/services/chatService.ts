import { supabase } from '../lib/supabase'

export type ChatConversation = {
  conversation_id: string
  conversation_type: 'direct' | 'project'
  project_id: string | null
  conversation_name: string | null
  created_by: string
  last_message_at: string
  last_read_at: string | null
  member_count: number
  direct_peer_name: string | null
  last_message_preview: string | null
  unread_count: number
}
export type DeletableChatConversation = {
  conversation_id: string
  conversation_name: string
  created_by: string
}
export type ChatMember = { user_id: string; full_name: string; role: string }
export type ChatCandidate = ChatMember
export type ChatProject = { id: string; project_name: string }
export type ChatAttachment = { id: string; message_id: string; storage_path: string; file_name: string; mime_type: string; file_size: number }
export type ChatReaction = { message_id: string; user_id: string; reaction: string }
export type ChatMessage = {
  id: string
  conversation_id: string
  sender_id: string
  content: string
  reply_to_message_id: string | null
  created_at: string
  updated_at: string
  sender?: { full_name: string } | null
  attachments: ChatAttachment[]
  reactions: ChatReaction[]
}
type ChatMessageRecord = Omit<ChatMessage, 'attachments' | 'reactions' | 'sender'> & { sender: { full_name: string }[] | null }

export async function loadChatWorkspace() {
  const [conversationResult, projectResult, deletableConversationResult] = await Promise.all([
    supabase.rpc('get_chat_conversations'),
    supabase.from('projects').select('id, project_name').order('project_name'),
    supabase.rpc('get_deletable_project_conversations'),
  ])
  if (conversationResult.error) throw conversationResult.error
  if (projectResult.error) throw projectResult.error
  if (deletableConversationResult.error) throw deletableConversationResult.error
  return {
    conversations: (conversationResult.data ?? []) as ChatConversation[],
    projects: (projectResult.data ?? []) as ChatProject[],
    deletableConversations: (deletableConversationResult.data ?? []) as DeletableChatConversation[],
  }
}

export async function loadChatConversation(conversationId: string, userId: string) {
  const [messageResult, memberResult] = await Promise.all([
    supabase.from('chat_messages')
      .select('id, conversation_id, sender_id, content, reply_to_message_id, created_at, updated_at, sender:profiles!chat_messages_sender_id_fkey(full_name)')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.rpc('get_chat_conversation_members', { target_conversation: conversationId }),
  ])
  const loadError = messageResult.error || memberResult.error
  if (loadError) throw loadError
  const messages = ((messageResult.data ?? []) as ChatMessageRecord[]).reverse()
  const messageIds = messages.map((message) => message.id)
  let attachments: ChatAttachment[] = []
  let reactions: ChatReaction[] = []
  if (messageIds.length) {
    const [attachmentResult, reactionResult] = await Promise.all([
      supabase.from('chat_message_attachments')
        .select('id, message_id, storage_path, file_name, mime_type, file_size')
        .in('message_id', messageIds),
      supabase.from('chat_message_reactions')
        .select('message_id, user_id, reaction')
        .in('message_id', messageIds),
    ])
    if (attachmentResult.error || reactionResult.error) throw attachmentResult.error ?? reactionResult.error
    attachments = (attachmentResult.data ?? []) as ChatAttachment[]
    reactions = (reactionResult.data ?? []) as ChatReaction[]
  }

  const readAt = new Date().toISOString()
  const { error: readError } = await supabase.from('chat_conversation_members')
    .update({ last_read_at: readAt })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
  if (readError) throw readError

  const members = (memberResult.data ?? []) as ChatMember[]
  const memberNames = new Map(members.map((member) => [member.user_id, member.full_name]))
  return {
    messages: messages.map((message) => ({
      ...message,
      sender: message.sender?.[0] ?? (memberNames.has(message.sender_id) ? { full_name: memberNames.get(message.sender_id)! } : null),
      attachments: attachments.filter((attachment) => attachment.message_id === message.id),
      reactions: reactions.filter((reaction) => reaction.message_id === message.id),
    })) as ChatMessage[],
    members,
    readAt,
  }
}

export async function listChatCandidates() {
  const { data, error } = await supabase.rpc('get_chat_candidates')
  if (error) throw error
  return (data ?? []) as ChatCandidate[]
}

export async function listProjectChatCandidates(projectId: string) {
  const { data, error } = await supabase.rpc('get_project_chat_candidates', { target_project: projectId })
  if (error) throw error
  return (data ?? []) as ChatCandidate[]
}

export async function listChatConversationMembers(conversationId: string) {
  const { data, error } = await supabase.rpc('get_chat_conversation_members', { target_conversation: conversationId })
  if (error) throw error
  return (data ?? []) as ChatMember[]
}

export async function startDirectChat(userId: string) {
  const { data, error } = await supabase.rpc('create_direct_conversation', { target_user: userId })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('The direct conversation was not created.')
  return data
}

export async function startProjectChat(projectId: string, name: string, memberIds: string[]) {
  const { data, error } = await supabase.rpc('create_project_conversation', {
    target_project: projectId,
    conversation_name: name,
    target_members: memberIds,
  })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('The project conversation was not created.')
  return data
}

export async function changeProjectChatMember(conversationId: string, userId: string, shouldAdd: boolean) {
  const { error } = await supabase.rpc('manage_project_conversation_member', {
    target_conversation: conversationId,
    target_user: userId,
    should_add: shouldAdd,
  })
  if (error) throw error
}

export async function getProjectConversationAttachmentPaths(conversationId: string) {
  const { data, error } = await supabase.rpc('get_project_conversation_attachment_paths', {
    target_conversation: conversationId,
  })
  if (error) throw error
  if (!Array.isArray(data) || !data.every((path: unknown) => typeof path === 'string')) {
    throw new Error('Unable to load group conversation attachments for deletion.')
  }
  return data as string[]
}

export async function deleteProjectConversation(conversationId: string) {
  const { error } = await supabase.rpc('delete_project_conversation', {
    target_conversation: conversationId,
  })
  if (error) throw error
}

export async function hideDirectConversationForSelf(conversationId: string) {
  const { error } = await supabase.rpc('hide_direct_conversation_for_self', {
    target_conversation: conversationId,
  })
  if (error) throw error
}

export async function sendChatMessage(conversationId: string, content: string, replyTo: string | null, mentionedUserIds: string[]) {
  const { data, error } = await supabase.rpc('send_chat_message', {
    target_conversation: conversationId,
    message_text: content,
    reply_to: replyTo,
    mentioned_user_ids: mentionedUserIds,
  })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('The message was not sent.')
  return data
}

export async function editChatMessage(messageId: string, content: string) {
  const trimmedContent = content.trim()
  if (!trimmedContent || trimmedContent.length > 4000) throw new Error('Messages must be between 1 and 4,000 characters.')
  const { error } = await supabase.from('chat_messages').update({ content: trimmedContent }).eq('id', messageId).select('id').single()
  if (error) throw error
}

export async function uploadChatAttachment(conversationId: string, messageId: string, userId: string, file: File) {
  if (file.size < 1 || file.size > 10 * 1024 * 1024) throw new Error('Chat attachments must be between 1 byte and 10 MB.')
  if (file.name.length > 255) throw new Error('Attachment names must be 255 characters or fewer.')
  const attachmentId = crypto.randomUUID()
  const safeName = file.name.replace(/[^\w.-]/g, '_').slice(-180)
  const storagePath = `${conversationId}/${messageId}/${attachmentId}/${safeName}`
  const { error: metadataError } = await supabase.from('chat_message_attachments').insert({
    id: attachmentId,
    message_id: messageId,
    uploaded_by: userId,
    storage_path: storagePath,
    file_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    file_size: file.size,
  })
  if (metadataError) throw new Error(`Attachment details could not be saved: ${metadataError.message}`)

  const { error: uploadError } = await supabase.storage.from('chat-attachments').upload(storagePath, file, { upsert: false })
  if (uploadError) {
    const { error: cleanupError } = await supabase.from('chat_message_attachments').delete().eq('id', attachmentId)
    throw new Error(cleanupError
      ? `Attachment upload failed: ${uploadError.message}. Cleanup also failed: ${cleanupError.message}`
      : `Attachment upload failed: ${uploadError.message}`)
  }
}

export async function toggleChatReaction(message: ChatMessage, userId: string, reaction: string) {
  const existing = message.reactions.some((item) => item.user_id === userId && item.reaction === reaction)
  const result = existing
    ? await supabase.from('chat_message_reactions').delete().eq('message_id', message.id).eq('user_id', userId).eq('reaction', reaction)
    : await supabase.from('chat_message_reactions').insert({ message_id: message.id, user_id: userId, reaction })
  if (result.error) throw result.error
}

export async function deleteChatMessage(message: ChatMessage) {
  const paths = message.attachments.map((attachment) => attachment.storage_path)
  if (paths.length) {
    const { error: storageError } = await supabase.storage.from('chat-attachments').remove(paths)
    if (storageError) throw storageError
    const { error: attachmentError } = await supabase.from('chat_message_attachments').delete().eq('message_id', message.id)
    if (attachmentError) throw attachmentError
  }
  const { error } = await supabase.from('chat_messages').delete().eq('id', message.id)
  if (error) throw error
}

export async function createChatAttachmentUrl(attachment: ChatAttachment) {
  const { data, error } = await supabase.storage.from('chat-attachments').createSignedUrl(attachment.storage_path, 60)
  if (error) throw error
  return data.signedUrl
}
