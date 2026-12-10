create or replace function public.can_delete_project_conversation(target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.chat_conversations c
      where c.id = target_conversation
        and c.conversation_type = 'project'
        and (c.created_by = auth.uid() or public.is_admin())
    );
$$;

revoke all on function public.can_delete_project_conversation(uuid) from public, anon;
grant execute on function public.can_delete_project_conversation(uuid) to authenticated;

create or replace function public.get_deletable_project_conversations()
returns table (conversation_id uuid, conversation_name text, created_by uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.id, c.name, c.created_by
  from public.chat_conversations c
  where auth.uid() is not null
    and c.conversation_type = 'project'
    and (c.created_by = auth.uid() or public.is_admin())
  order by c.name;
$$;

revoke all on function public.get_deletable_project_conversations() from public, anon;
grant execute on function public.get_deletable_project_conversations() to authenticated;

grant delete on public.chat_conversations to authenticated;
drop policy if exists "chat_conversations_delete_creator_or_admin" on public.chat_conversations;
create policy "chat_conversations_delete_creator_or_admin" on public.chat_conversations
  for delete to authenticated using (public.can_delete_project_conversation(id));

create or replace function public.get_project_conversation_attachment_paths(target_conversation uuid)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  attachment_paths text[];
begin
  if auth.uid() is null or not public.can_delete_project_conversation(target_conversation) then
    raise exception 'Only the group creator or an administrator can delete this group conversation.'
      using errcode = '42501';
  end if;

  select coalesce(array_agg(attachment.storage_path), '{}'::text[])
  into attachment_paths
  from public.chat_messages message
  join public.chat_message_attachments attachment on attachment.message_id = message.id
  where message.conversation_id = target_conversation;

  return attachment_paths;
end;
$$;

create or replace function public.delete_project_conversation(target_conversation uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  target_type text;
  creator_id uuid;
begin
  if caller_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select c.conversation_type, c.created_by
  into target_type, creator_id
  from public.chat_conversations c
  where c.id = target_conversation
  for update;

  if not found then
    raise exception 'The conversation no longer exists.' using errcode = '22023';
  end if;
  if target_type <> 'project' then
    raise exception 'Direct conversations cannot be deleted here.' using errcode = '42501';
  end if;
  if creator_id <> caller_id and not public.is_admin() then
    raise exception 'Only the group creator or an administrator can delete this group conversation.'
      using errcode = '42501';
  end if;

  delete from public.chat_conversations
  where id = target_conversation and conversation_type = 'project';
end;
$$;

revoke all on function public.get_project_conversation_attachment_paths(uuid) from public, anon;
revoke all on function public.delete_project_conversation(uuid) from public, anon;
grant execute on function public.get_project_conversation_attachment_paths(uuid) to authenticated;
grant execute on function public.delete_project_conversation(uuid) to authenticated;

grant delete on public.chat_conversation_members to authenticated;
drop policy if exists "chat_direct_members_delete_self" on public.chat_conversation_members;
create policy "chat_direct_members_delete_self" on public.chat_conversation_members
  for delete to authenticated using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.chat_conversations c
      where c.id = conversation_id
        and c.conversation_type = 'direct'
    )
  );

create or replace function public.hide_direct_conversation_for_self(target_conversation uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.chat_conversations c
    join public.chat_conversation_members m on m.conversation_id = c.id
    where c.id = target_conversation
      and c.conversation_type = 'direct'
      and m.user_id = caller_id
  ) then
    raise exception 'Only a participant can hide this direct conversation.' using errcode = '42501';
  end if;

  delete from public.chat_conversation_members
  where conversation_id = target_conversation and user_id = caller_id;
end;
$$;

revoke all on function public.hide_direct_conversation_for_self(uuid) from public, anon;
grant execute on function public.hide_direct_conversation_for_self(uuid) to authenticated;

create or replace function public.get_chat_conversations()
returns table (
  conversation_id uuid,
  conversation_type text,
  project_id uuid,
  conversation_name text,
  created_by uuid,
  last_message_at timestamptz,
  last_read_at timestamptz,
  member_count bigint,
  direct_peer_name text,
  last_message_preview text,
  unread_count bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    c.id,
    c.conversation_type,
    c.project_id,
    c.name,
    c.created_by,
    c.last_message_at,
    mine.last_read_at,
    (
      select count(*)
      from public.chat_conversation_members active_member
      where active_member.conversation_id = c.id
        and public.user_is_conversation_member(active_member.user_id, c.id)
    ),
    (
      select peer.full_name
      from public.profiles peer
      where peer.id = case
        when split_part(c.direct_key, ':', 1)::uuid = (select auth.uid())
          then split_part(c.direct_key, ':', 2)::uuid
        else split_part(c.direct_key, ':', 1)::uuid
      end
      limit 1
    ),
    latest.content,
    (
      select count(*)
      from public.chat_messages unread
      where unread.conversation_id = c.id
        and unread.sender_id <> (select auth.uid())
        and unread.created_at > coalesce(mine.last_read_at, '-infinity'::timestamptz)
    )
  from public.chat_conversations c
  join public.chat_conversation_members mine
    on mine.conversation_id = c.id and mine.user_id = (select auth.uid())
  left join lateral (
    select case when message.deleted_at is null then message.content else 'Message deleted' end as content
    from public.chat_messages message
    where message.conversation_id = c.id
    order by message.created_at desc
    limit 1
  ) latest on true
  where (select auth.uid()) is not null
    and public.user_is_conversation_member((select auth.uid()), c.id)
  order by c.last_message_at desc;
$$;

drop policy if exists "chat_attachment_storage_delete_owner_or_manager" on storage.objects;
create policy "chat_attachment_storage_delete_owner_or_manager" on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-attachments'
    and exists (
      select 1
      from public.chat_message_attachments attachment
      join public.chat_messages message on message.id = attachment.message_id
      join public.chat_conversations conversation on conversation.id = message.conversation_id
      where attachment.storage_path = name
        and (
          attachment.uploaded_by = (select auth.uid())
          or (conversation.project_id is not null and public.can_manage_project(conversation.project_id))
          or conversation.created_by = (select auth.uid())
          or public.is_admin()
        )
    )
  );

alter table public.chat_conversations replica identity full;
do $$
declare
  publication_has_all_tables boolean;
begin
  select puballtables into publication_has_all_tables
  from pg_publication where pubname = 'supabase_realtime';
  if publication_has_all_tables is null then
    execute 'create publication supabase_realtime';
    publication_has_all_tables := false;
  end if;
  if not publication_has_all_tables and not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'chat_conversations'
  ) then
    execute 'alter publication supabase_realtime add table public.chat_conversations';
  end if;
end;
$$;
