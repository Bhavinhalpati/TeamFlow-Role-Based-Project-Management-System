create table public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null check (conversation_type in ('direct', 'project')),
  project_id uuid references public.projects(id) on delete cascade,
  name text check (name is null or char_length(trim(name)) between 1 and 120),
  direct_key text unique,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  constraint chat_conversation_type_fields check (
    (conversation_type = 'direct' and project_id is null and direct_key is not null and name is null)
    or (conversation_type = 'project' and project_id is not null and direct_key is null and name is not null)
  )
);

create index chat_conversations_project_idx on public.chat_conversations(project_id, last_message_at desc)
  where project_id is not null;

create table public.chat_conversation_members (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create index chat_members_user_idx on public.chat_conversation_members(user_id, conversation_id);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 4000),
  reply_to_message_id uuid references public.chat_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index chat_messages_conversation_created_idx on public.chat_messages(conversation_id, created_at desc);
create index chat_messages_sender_created_idx on public.chat_messages(sender_id, created_at desc);

create table public.chat_message_mentions (
  message_id uuid not null references public.chat_messages(id) on delete cascade deferrable initially deferred,
  mentioned_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, mentioned_user_id)
);

create table public.chat_message_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (char_length(reaction) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, reaction)
);

create table public.chat_message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  mime_type text not null check (char_length(mime_type) between 1 and 160),
  file_size integer not null check (file_size between 1 and 10485760),
  created_at timestamptz not null default now()
);

create index chat_attachments_message_idx on public.chat_message_attachments(message_id, created_at);

alter table public.chat_conversations enable row level security;
alter table public.chat_conversation_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_message_mentions enable row level security;
alter table public.chat_message_reactions enable row level security;
alter table public.chat_message_attachments enable row level security;

alter table public.notifications
  add column conversation_id uuid references public.chat_conversations(id) on delete cascade,
  add column message_id uuid references public.chat_messages(id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
  check (notification_type in (
    'task_assigned', 'comment', 'mention', 'deadline',
    'chat_message', 'chat_mention', 'chat_reply', 'group_invite'
  ));
alter table public.notifications drop constraint if exists notifications_check;
alter table public.notifications add constraint notifications_reference_check
  check (task_id is not null or project_id is not null or message_id is not null);
create index notifications_conversation_idx on public.notifications(conversation_id, created_at desc)
  where conversation_id is not null;

revoke all on public.chat_conversations, public.chat_conversation_members, public.chat_messages,
  public.chat_message_mentions, public.chat_message_reactions, public.chat_message_attachments
  from anon, authenticated;
grant select on public.chat_conversations, public.chat_conversation_members, public.chat_messages,
  public.chat_message_mentions, public.chat_message_reactions, public.chat_message_attachments
  to authenticated;
grant update (last_read_at) on public.chat_conversation_members to authenticated;
grant update (content) on public.chat_messages to authenticated;
grant delete on public.chat_messages to authenticated;
grant insert, delete on public.chat_message_reactions to authenticated;
grant insert, delete on public.chat_message_attachments to authenticated;

create or replace function public.user_is_conversation_member(target_user uuid, target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.chat_conversation_members m
    join public.chat_conversations c on c.id = m.conversation_id
    where m.conversation_id = target_conversation
      and m.user_id = target_user
      and (
        c.conversation_type = 'direct'
        or exists (
          select 1 from public.profiles p
          where p.id = target_user and p.role = 'admin'
        )
        or exists (
          select 1 from public.projects p
          where p.id = c.project_id and p.manager_id = target_user
        )
        or exists (
          select 1 from public.project_members pm
          where pm.project_id = c.project_id and pm.user_id = target_user
        )
      )
  );
$$;

create or replace function public.is_conversation_member(target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and public.user_is_conversation_member((select auth.uid()), target_conversation);
$$;

create policy "chat_conversations_select_member" on public.chat_conversations
  for select to authenticated using (public.is_conversation_member(id));
create policy "chat_members_select_conversation_member" on public.chat_conversation_members
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "chat_members_update_own_read_state" on public.chat_conversation_members
  for update to authenticated using (
    user_id = (select auth.uid()) and public.is_conversation_member(conversation_id)
  ) with check (
    user_id = (select auth.uid()) and public.is_conversation_member(conversation_id)
  );
create policy "chat_messages_select_conversation_member" on public.chat_messages
  for select to authenticated using (public.is_conversation_member(conversation_id));
create policy "chat_messages_update_own" on public.chat_messages
  for update to authenticated using (
    sender_id = (select auth.uid()) and public.is_conversation_member(conversation_id)
  ) with check (
    sender_id = (select auth.uid()) and public.is_conversation_member(conversation_id)
  );
create policy "chat_messages_delete_own" on public.chat_messages
  for delete to authenticated using (
    sender_id = (select auth.uid()) and public.is_conversation_member(conversation_id)
  );
create policy "chat_mentions_select_conversation_member" on public.chat_message_mentions
  for select to authenticated using (
    exists (
      select 1 from public.chat_messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );
create policy "chat_reactions_select_conversation_member" on public.chat_message_reactions
  for select to authenticated using (
    exists (
      select 1 from public.chat_messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );
create policy "chat_reactions_insert_self" on public.chat_message_reactions
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.chat_messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );
create policy "chat_reactions_delete_self" on public.chat_message_reactions
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "chat_attachments_select_conversation_member" on public.chat_message_attachments
  for select to authenticated using (
    exists (
      select 1 from public.chat_messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );
create policy "chat_attachments_insert_own_message" on public.chat_message_attachments
  for insert to authenticated with check (
    uploaded_by = (select auth.uid())
    and exists (
      select 1 from public.chat_messages m
      where m.id = message_id
        and m.sender_id = (select auth.uid())
        and public.is_conversation_member(m.conversation_id)
    )
  );
create policy "chat_attachments_delete_uploader" on public.chat_message_attachments
  for delete to authenticated using (uploaded_by = (select auth.uid()));

create or replace function public.guard_chat_member_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.conversation_id is distinct from old.conversation_id
    or new.user_id is distinct from old.user_id
    or new.joined_at is distinct from old.joined_at then
    raise exception 'Only your conversation read state can be updated.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger chat_members_guard_update
  before update on public.chat_conversation_members
  for each row execute function public.guard_chat_member_update();

create or replace function public.guard_chat_message_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.conversation_id is distinct from old.conversation_id
    or new.sender_id is distinct from old.sender_id
    or new.reply_to_message_id is distinct from old.reply_to_message_id
    or new.created_at is distinct from old.created_at
    or old.deleted_at is not null then
    raise exception 'Message identity and replies cannot be changed.' using errcode = '42501';
  end if;
  if new.deleted_at is not null then
    raise exception 'Use message deletion to remove a message.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger chat_messages_guard_update
  before update on public.chat_messages
  for each row execute function public.guard_chat_message_update();

create or replace function public.create_direct_conversation(target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  conversation_id uuid;
  conversation_key text;
begin
  if caller_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if target_user is null or target_user = caller_id
    or not exists (select 1 from public.profiles p where p.id = target_user) then
    raise exception 'Select another active team member.' using errcode = '22023';
  end if;
  if not public.is_admin() and not exists (
    select 1
    from public.projects p
    where (
      p.manager_id = caller_id
      or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.user_id = caller_id)
    )
    and (
      p.manager_id = target_user
      or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.user_id = target_user)
    )
  ) then
    raise exception 'Direct messages are limited to members of a shared project.' using errcode = '42501';
  end if;

  conversation_key := least(caller_id, target_user)::text || ':' || greatest(caller_id, target_user)::text;
  insert into public.chat_conversations (conversation_type, direct_key, created_by)
  values ('direct', conversation_key, caller_id)
  on conflict (direct_key) do nothing;
  select c.id into conversation_id
  from public.chat_conversations c where c.direct_key = conversation_key;

  insert into public.chat_conversation_members (conversation_id, user_id)
  values (conversation_id, caller_id), (conversation_id, target_user)
  on conflict do nothing;

  return conversation_id;
end;
$$;

create or replace function public.can_manage_project_chat(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.can_manage_project(target_project)
    and (
      public.is_admin()
      or not exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'manager'
      )
      or exists (
        select 1 from public.projects p
        where p.id = target_project and p.manager_id = (select auth.uid())
      )
    );
$$;

create or replace function public.get_chat_candidates()
returns table (user_id uuid, full_name text, role public.app_role)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, p.role
  from public.profiles p
  where p.id <> (select auth.uid())
    and (
      public.is_admin()
      or exists (
        select 1
        from public.projects project
        where (
          project.manager_id = (select auth.uid())
          or exists (
            select 1 from public.project_members self_member
            where self_member.project_id = project.id and self_member.user_id = (select auth.uid())
          )
        )
        and (
          project.manager_id = p.id
          or exists (
            select 1 from public.project_members other_member
            where other_member.project_id = project.id and other_member.user_id = p.id
          )
        )
      )
    )
  order by p.full_name;
end;
$$;

create or replace function public.get_project_chat_candidates(target_project uuid)
returns table (user_id uuid, full_name text, role public.app_role)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.can_manage_project_chat(target_project) then
    raise exception 'You cannot view this project team.' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, p.role
  from public.profiles p
  where p.id = (select project.manager_id from public.projects project where project.id = target_project)
    or p.role = 'admin'
    or exists (
      select 1 from public.project_members pm
      where pm.project_id = target_project and pm.user_id = p.id
    )
  order by p.full_name;
end;
$$;

create or replace function public.get_chat_conversation_members(target_conversation uuid)
returns table (user_id uuid, full_name text, role public.app_role)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_conversation_member(target_conversation) then
    raise exception 'You cannot view this conversation team.' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, p.role
  from public.chat_conversation_members cm
  join public.profiles p on p.id = cm.user_id
  where cm.conversation_id = target_conversation
    and public.user_is_conversation_member(cm.user_id, target_conversation)
  order by p.full_name;
end;
$$;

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
      from public.chat_conversation_members peer_member
      join public.profiles peer on peer.id = peer_member.user_id
      where peer_member.conversation_id = c.id
        and peer_member.user_id <> (select auth.uid())
        and public.user_is_conversation_member(peer_member.user_id, c.id)
      order by peer.full_name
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

create or replace function public.create_project_conversation(
  target_project uuid,
  conversation_name text,
  target_members uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  new_conversation_id uuid := gen_random_uuid();
  distinct_members uuid[];
  project_manager uuid;
begin
  if caller_id is null or not public.can_manage_project_chat(target_project) then
    raise exception 'You cannot create a group for this project.' using errcode = '42501';
  end if;
  if conversation_name is null or char_length(trim(conversation_name)) not between 1 and 120 then
    raise exception 'Group name must be between 1 and 120 characters.' using errcode = '22023';
  end if;
  select p.manager_id into project_manager from public.projects p where p.id = target_project;
  if project_manager is null then
    raise exception 'Project not found.' using errcode = '22023';
  end if;

  select array_agg(member_id order by member_id) into distinct_members
  from (
    select distinct requested.member_id
    from unnest(coalesce(target_members, '{}'::uuid[])) requested(member_id)
    where requested.member_id is not null
    union
    select caller_id
  ) selected_members;

  if cardinality(distinct_members) < 2 then
    raise exception 'Select at least one teammate for a project group.' using errcode = '22023';
  end if;
  if cardinality(distinct_members) > 50 then
    raise exception 'Project groups are limited to 50 members.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(distinct_members) requested(member_id)
    where requested.member_id <> project_manager
      and not exists (
        select 1 from public.profiles admin_profile
        where admin_profile.id = requested.member_id and admin_profile.role = 'admin'
      )
      and not exists (
        select 1 from public.project_members pm
        where pm.project_id = target_project and pm.user_id = requested.member_id
      )
  ) then
    raise exception 'Every group member must belong to this project.' using errcode = '42501';
  end if;

  insert into public.chat_conversations (id, conversation_type, project_id, name, created_by)
  values (new_conversation_id, 'project', target_project, trim(conversation_name), caller_id);
  insert into public.chat_conversation_members (conversation_id, user_id)
  select new_conversation_id, member_id
  from unnest(distinct_members) as selected_member(member_id)
  on conflict do nothing;

  insert into public.notifications (
    recipient_id, actor_id, notification_type, title, body, project_id, conversation_id, dedupe_key
  )
  select member_id, caller_id, 'group_invite', 'Added to a project group',
    trim(conversation_name), target_project, new_conversation_id,
    'chat-group:' || new_conversation_id::text || ':' || member_id::text || ':' || gen_random_uuid()::text
  from unnest(distinct_members) as invited_member(member_id)
  where member_id <> caller_id;

  return new_conversation_id;
end;
$$;

create or replace function public.manage_project_conversation_member(
  target_conversation uuid,
  target_user uuid,
  should_add boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_project uuid;
  conversation_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  select c.project_id, c.name into target_project, conversation_name
  from public.chat_conversations c
  where c.id = target_conversation and c.conversation_type = 'project';
  if target_project is null or not public.can_manage_project_chat(target_project) then
    raise exception 'You cannot manage members of this project group.' using errcode = '42501';
  end if;
  if should_add then
    if not exists (
      select 1 from public.profiles p
      where p.id = target_user
        and (p.role = 'admin'
          or p.id = (select pr.manager_id from public.projects pr where pr.id = target_project)
          or exists (
            select 1 from public.project_members pm
            where pm.project_id = target_project and pm.user_id = p.id
          ))
    ) then
      raise exception 'The selected user is not a member of this project.' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.chat_conversation_members cm
      where cm.conversation_id = target_conversation and cm.user_id = target_user
    ) and (
      select count(*) from public.chat_conversation_members cm
      where cm.conversation_id = target_conversation
    ) >= 50 then
      raise exception 'Project groups are limited to 50 members.' using errcode = '22023';
    end if;
    insert into public.chat_conversation_members (conversation_id, user_id)
    values (target_conversation, target_user)
    on conflict do nothing;
    if found and target_user <> auth.uid() then
      insert into public.notifications (
        recipient_id, actor_id, notification_type, title, body, project_id, conversation_id, dedupe_key
      ) values (
        target_user, auth.uid(), 'group_invite', 'Added to a project group',
        conversation_name, target_project, target_conversation,
        'chat-group:' || target_conversation::text || ':' || target_user::text || ':' || gen_random_uuid()::text
      );
    end if;
  else
    delete from public.chat_conversation_members
    where conversation_id = target_conversation and user_id = target_user;
  end if;
end;
$$;

create or replace function public.send_chat_message(
  target_conversation uuid,
  message_text text,
  reply_to uuid default null,
  mentioned_user_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  new_message_id uuid := gen_random_uuid();
  mentions uuid[];
begin
  if caller_id is null or not public.is_conversation_member(target_conversation) then
    raise exception 'You cannot send a message to this conversation.' using errcode = '42501';
  end if;
  if message_text is null or char_length(trim(message_text)) not between 1 and 4000 then
    raise exception 'Messages must contain between 1 and 4,000 characters.' using errcode = '22023';
  end if;
  if reply_to is not null and not exists (
    select 1 from public.chat_messages m
    where m.id = reply_to and m.conversation_id = target_conversation
  ) then
    raise exception 'The reply message is not part of this conversation.' using errcode = '22023';
  end if;

  select array_agg(member_id order by member_id) into mentions
  from (
    select distinct requested.mentioned_user_id as member_id
    from unnest(coalesce(mentioned_user_ids, '{}'::uuid[])) requested(mentioned_user_id)
    where requested.mentioned_user_id is not null
      and requested.mentioned_user_id <> caller_id
  ) selected_mentions;
  if coalesce(cardinality(mentions), 0) > 50 or exists (
    select 1 from unnest(coalesce(mentions, '{}'::uuid[])) requested(member_id)
    where not exists (
      select 1 from public.chat_conversation_members cm
      where cm.conversation_id = target_conversation and cm.user_id = requested.member_id
    )
  ) then
    raise exception 'Mentioned members must belong to this conversation.' using errcode = '42501';
  end if;

  insert into public.chat_message_mentions (message_id, mentioned_user_id)
  select new_message_id, member_id
  from unnest(coalesce(mentions, '{}'::uuid[])) as mentioned_member(member_id);
  insert into public.chat_messages (id, conversation_id, sender_id, content, reply_to_message_id)
  values (new_message_id, target_conversation, caller_id, trim(message_text), reply_to);
  return new_message_id;
end;
$$;

create or replace function public.notify_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  sender_name text;
  project_ref uuid;
begin
  select p.full_name into sender_name from public.profiles p where p.id = new.sender_id;
  select c.project_id into project_ref
  from public.chat_conversations c where c.id = new.conversation_id;

  insert into public.notifications (
    recipient_id, actor_id, notification_type, title, body, project_id, conversation_id, message_id, dedupe_key
  )
  select cm.user_id,
    new.sender_id,
    case
      when mention.message_id is not null then 'chat_mention'
      when new.reply_to_message_id is not null then 'chat_reply'
      else 'chat_message'
    end,
    case
      when mention.message_id is not null then sender_name || ' mentioned you'
      when new.reply_to_message_id is not null then sender_name || ' replied'
      else 'Message from ' || sender_name
    end,
    left(new.content, 300),
    project_ref,
    new.conversation_id,
    new.id,
    'chat-message:' || new.id::text || ':' || cm.user_id::text
  from public.chat_conversation_members cm
  left join public.chat_message_mentions mention
    on mention.message_id = new.id and mention.mentioned_user_id = cm.user_id
  where cm.conversation_id = new.conversation_id
    and cm.user_id <> new.sender_id
    and public.user_is_conversation_member(cm.user_id, new.conversation_id);

  update public.chat_conversations
  set updated_at = now(), last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

create trigger chat_messages_notify_and_touch
  after insert on public.chat_messages
  for each row execute function public.notify_chat_message();

create or replace function public.guard_notification_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.recipient_id is distinct from old.recipient_id
    or new.actor_id is distinct from old.actor_id
    or new.notification_type is distinct from old.notification_type
    or new.title is distinct from old.title
    or new.body is distinct from old.body
    or new.task_id is distinct from old.task_id
    or new.project_id is distinct from old.project_id
    or new.conversation_id is distinct from old.conversation_id
    or new.message_id is distinct from old.message_id
    or new.dedupe_key is distinct from old.dedupe_key
    or new.created_at is distinct from old.created_at then
    raise exception 'Only a notification read state can be updated.' using errcode = '42501';
  end if;
  return new;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-attachments', 'chat-attachments', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

create policy "chat_attachment_storage_read_member" on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-attachments'
    and exists (
      select 1
      from public.chat_message_attachments attachment
      join public.chat_messages message on message.id = attachment.message_id
      where attachment.storage_path = name
        and public.is_conversation_member(message.conversation_id)
    )
  );
create policy "chat_attachment_storage_insert_member" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-attachments'
    and exists (
      select 1
      from public.chat_message_attachments attachment
      join public.chat_messages message on message.id = attachment.message_id
      where attachment.storage_path = name
        and attachment.uploaded_by = (select auth.uid())
        and message.sender_id = (select auth.uid())
        and public.is_conversation_member(message.conversation_id)
    )
  );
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
        )
    )
  );

drop policy if exists "teamflow_chat_private_channel_select" on realtime.messages;
create policy "teamflow_chat_private_channel_select" on realtime.messages
  for select to authenticated using (
    case
      when realtime.topic() ~ '^teamflow-chat:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      then public.is_conversation_member(split_part(realtime.topic(), ':', 2)::uuid)
      else false
    end
  );
drop policy if exists "teamflow_chat_private_channel_insert" on realtime.messages;
create policy "teamflow_chat_private_channel_insert" on realtime.messages
  for insert to authenticated with check (
    case
      when realtime.topic() ~ '^teamflow-chat:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      then public.is_conversation_member(split_part(realtime.topic(), ':', 2)::uuid)
      else false
    end
  );

alter table public.chat_messages replica identity full;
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
  if not publication_has_all_tables then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.chat_messages';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversation_members'
    ) then
      execute 'alter publication supabase_realtime add table public.chat_conversation_members';
    end if;
  end if;
end;
$$;

revoke all on function public.is_conversation_member(uuid) from public, anon;
revoke all on function public.user_is_conversation_member(uuid, uuid) from public, anon, authenticated;
revoke all on function public.guard_chat_member_update() from public, anon, authenticated;
revoke all on function public.guard_chat_message_update() from public, anon, authenticated;
revoke all on function public.create_direct_conversation(uuid) from public, anon;
revoke all on function public.can_manage_project_chat(uuid) from public, anon, authenticated;
revoke all on function public.get_chat_candidates() from public, anon;
revoke all on function public.get_project_chat_candidates(uuid) from public, anon;
revoke all on function public.get_chat_conversation_members(uuid) from public, anon;
revoke all on function public.get_chat_conversations() from public, anon;
revoke all on function public.create_project_conversation(uuid, text, uuid[]) from public, anon;
revoke all on function public.manage_project_conversation_member(uuid, uuid, boolean) from public, anon;
revoke all on function public.send_chat_message(uuid, text, uuid, uuid[]) from public, anon;
revoke all on function public.notify_chat_message() from public, anon, authenticated;
grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.create_direct_conversation(uuid) to authenticated;
grant execute on function public.get_chat_candidates() to authenticated;
grant execute on function public.get_project_chat_candidates(uuid) to authenticated;
grant execute on function public.get_chat_conversation_members(uuid) to authenticated;
grant execute on function public.get_chat_conversations() to authenticated;
grant execute on function public.create_project_conversation(uuid, text, uuid[]) to authenticated;
grant execute on function public.manage_project_conversation_member(uuid, uuid, boolean) to authenticated;
grant execute on function public.send_chat_message(uuid, text, uuid, uuid[]) to authenticated;
