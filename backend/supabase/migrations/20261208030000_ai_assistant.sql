create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'New conversation' check (char_length(trim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_conversations_user_updated_idx on public.ai_conversations(user_id, updated_at desc);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(trim(content)) between 1 and 8000),
  created_at timestamptz not null default now()
);

create index ai_messages_conversation_created_idx on public.ai_messages(conversation_id, created_at);

create table public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_type text not null check (request_type in ('chat', 'task_assist', 'risk', 'report')),
  token_usage integer not null default 0 check (token_usage between 0 and 16000),
  created_at timestamptz not null default now()
);

create index ai_usage_user_created_idx on public.ai_usage_logs(user_id, created_at desc);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage_logs enable row level security;

grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert on public.ai_messages to authenticated;
grant select on public.ai_usage_logs to authenticated;

create policy "ai_conversations_select_owner" on public.ai_conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_conversations_insert_owner" on public.ai_conversations
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "ai_conversations_update_owner" on public.ai_conversations
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "ai_conversations_delete_owner" on public.ai_conversations
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "ai_messages_select_conversation_owner" on public.ai_messages
  for select to authenticated using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );
create policy "ai_messages_insert_conversation_owner" on public.ai_messages
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and role = 'user'
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );
create policy "ai_usage_select_owner" on public.ai_usage_logs
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.guard_ai_conversation_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.created_at is distinct from old.created_at then
    raise exception 'Conversation ownership and identity cannot be changed.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger ai_conversations_guard_update
  before update on public.ai_conversations
  for each row execute function public.guard_ai_conversation_update();

create or replace function public.touch_ai_conversation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.ai_conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

create trigger ai_messages_touch_conversation
  after insert on public.ai_messages
  for each row execute function public.touch_ai_conversation();

create or replace function public.record_ai_usage(target_type text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  usage_id uuid;
  recent_requests integer;
begin
  if caller_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if target_type is null or target_type not in ('chat', 'task_assist', 'risk', 'report') then
    raise exception 'Unsupported AI request type.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(caller_id::text, 0));
  select count(*) into recent_requests
  from public.ai_usage_logs
  where user_id = caller_id and created_at > now() - interval '1 minute';

  if recent_requests >= 6 then
    raise exception 'AI request limit reached. Try again in a minute.' using errcode = 'P0001';
  end if;

  insert into public.ai_usage_logs (user_id, request_type)
  values (caller_id, target_type)
  returning id into usage_id;

  return usage_id;
end;
$$;

create or replace function public.finish_ai_usage(target_usage uuid, total_tokens integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or total_tokens is null or total_tokens not between 0 and 16000 then
    raise exception 'Invalid AI usage update.' using errcode = '42501';
  end if;
  update public.ai_usage_logs
  set token_usage = total_tokens
  where id = target_usage and user_id = (select auth.uid());
  if not found then
    raise exception 'AI usage record not found.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.guard_ai_conversation_update() from public, anon, authenticated;
revoke all on function public.touch_ai_conversation() from public, anon, authenticated;
revoke all on function public.record_ai_usage(text) from public, anon;
revoke all on function public.finish_ai_usage(uuid, integer) from public, anon;
grant execute on function public.record_ai_usage(text) to authenticated;
grant execute on function public.finish_ai_usage(uuid, integer) to authenticated;
