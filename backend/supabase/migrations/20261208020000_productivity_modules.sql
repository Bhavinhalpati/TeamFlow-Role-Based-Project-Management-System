create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  notification_type text not null check (notification_type in ('task_assigned', 'comment', 'mention', 'deadline')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 500),
  task_id uuid references public.tasks(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  dedupe_key text unique,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (task_id is not null or project_id is not null)
);

create index notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);
create index notifications_unread_recipient_idx on public.notifications(recipient_id) where read_at is null;

create table public.comment_mentions (
  comment_id uuid not null references public.comments(id) on delete cascade deferrable initially deferred,
  mentioned_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, mentioned_user_id)
);

alter table public.notifications enable row level security;
alter table public.comment_mentions enable row level security;

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke all on public.comment_mentions from anon, authenticated;
grant select on public.comment_mentions to authenticated;

create policy "notifications_select_recipient" on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
create policy "notifications_update_recipient_read_state" on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
create policy "comment_mentions_select_task_access" on public.comment_mentions
  for select to authenticated using (
    exists (
      select 1
      from public.comments c
      where c.id = comment_id
        and public.can_access_task(c.task_id)
    )
  );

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
    or new.dedupe_key is distinct from old.dedupe_key
    or new.created_at is distinct from old.created_at then
    raise exception 'Only a notification read state can be updated.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger notifications_guard_update
  before update on public.notifications
  for each row execute function public.guard_notification_update();

create or replace function public.can_user_access_task(target_user uuid, target_task uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.tasks t
    join public.projects project on project.id = t.project_id
    join public.profiles viewer on viewer.id = target_user
    where t.id = target_task
      and (
        viewer.role = 'admin'
        or (
          public.role_has_permission_for(viewer.role, viewer.custom_role_id, 'projects.view')
          and (
            project.manager_id = viewer.id
            or exists (
              select 1 from public.project_members pm
              where pm.project_id = project.id and pm.user_id = viewer.id
            )
          )
          and (
            public.role_has_permission_for(viewer.role, viewer.custom_role_id, 'tasks.manage')
            or (
              public.role_has_permission_for(viewer.role, viewer.custom_role_id, 'tasks.view')
              and (
                t.assigned_to = viewer.id
                or (viewer.custom_role_id is not null and t.assigned_role_id = viewer.custom_role_id)
              )
            )
          )
        )
      )
  );
$$;

create or replace function public.get_task_mention_candidates(target_task uuid)
returns table (user_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.can_access_task(target_task) then
    raise exception 'You cannot view mention candidates for this task.' using errcode = '42501';
  end if;
  if not public.has_permission('team.view') then
    return;
  end if;

  return query
  select p.id, p.full_name
  from public.profiles p
  where p.id <> (select auth.uid())
    and public.can_user_access_task(p.id, target_task)
    and exists (
      select 1
      from public.tasks t
      join public.project_members pm on pm.project_id = t.project_id
      where t.id = target_task and pm.user_id = p.id
    )
  order by p.full_name;
end;
$$;

create or replace function public.add_task_comment(
  target_task uuid,
  comment_text text,
  mentioned_user_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  new_comment_id uuid := gen_random_uuid();
begin
  if current_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if comment_text is null or char_length(trim(comment_text)) not between 1 and 2000 then
    raise exception 'Comments must contain between 1 and 2000 characters.' using errcode = '22023';
  end if;
  if not public.has_permission('comments.create') or not public.can_access_task(target_task) then
    raise exception 'You cannot comment on this task.' using errcode = '42501';
  end if;
  if exists (
    select 1
    from (
      select distinct mentioned_user_id
      from unnest(coalesce(mentioned_user_ids, '{}'::uuid[])) as mentions(mentioned_user_id)
      where mentioned_user_id is not null and mentioned_user_id <> current_user_id
    ) requested
    where not public.can_user_access_task(requested.mentioned_user_id, target_task)
  ) then
    raise exception 'Mentioned members must already have access to this task.' using errcode = '42501';
  end if;

  insert into public.comment_mentions (comment_id, mentioned_user_id)
  select new_comment_id, requested.mentioned_user_id
  from (
    select distinct mentioned_user_id
    from unnest(coalesce(mentioned_user_ids, '{}'::uuid[])) as mentions(mentioned_user_id)
    where mentioned_user_id is not null and mentioned_user_id <> current_user_id
  ) requested;

  insert into public.comments (id, task_id, user_id, comment)
  values (new_comment_id, target_task, current_user_id, trim(comment_text));

  return new_comment_id;
end;
$$;

create or replace function public.get_team_workload()
returns table (
  user_id uuid,
  full_name text,
  role_name text,
  project_count bigint,
  total_tasks bigint,
  todo_tasks bigint,
  in_progress_tasks bigint,
  review_tasks bigint,
  completed_tasks bigint,
  overdue_tasks bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null
    or not public.has_permission('tasks.manage')
    or not public.has_permission('team.view') then
    raise exception 'You cannot view team workload.' using errcode = '42501';
  end if;

  return query
  select
    team_member.id,
    team_member.full_name,
    coalesce(custom_role.name, initcap(team_member.role::text)),
    count(distinct team_member.project_id),
    count(distinct task.id),
    count(distinct task.id) filter (where task.status = 'todo'),
    count(distinct task.id) filter (where task.status = 'in_progress'),
    count(distinct task.id) filter (where task.status = 'review'),
    count(distinct task.id) filter (where task.status = 'completed'),
    count(distinct task.id) filter (where task.due_date < current_date and task.status <> 'completed')
  from (
    select distinct p.id, p.full_name, p.role, p.custom_role_id, pm.project_id
    from public.project_members pm
    join public.profiles p on p.id = pm.user_id
    where public.role_has_permission_for(p.role, p.custom_role_id, 'tasks.update_status')
      and public.can_manage_project(pm.project_id)
  ) team_member
  left join public.custom_roles custom_role on custom_role.id = team_member.custom_role_id
  left join public.tasks task
    on task.project_id = team_member.project_id
    and (task.assigned_to = team_member.id or task.claimed_by = team_member.id)
  group by team_member.id, team_member.full_name, team_member.role, custom_role.name
  order by team_member.full_name;
end;
$$;

create or replace function public.notify_task_assignment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_user_id uuid := coalesce(auth.uid(), new.created_by);
begin
  if tg_op = 'UPDATE' then
    if new.project_id is not distinct from old.project_id
      and new.assigned_to is not distinct from old.assigned_to
      and new.assigned_role_id is not distinct from old.assigned_role_id then
      return new;
    end if;
  end if;

  if new.assigned_to is not null and new.assigned_to <> actor_user_id then
    insert into public.notifications (recipient_id, actor_id, notification_type, title, body, task_id, project_id)
    values (
      new.assigned_to,
      actor_user_id,
      'task_assigned',
      'A task was assigned to you',
      new.title,
      new.id,
      new.project_id
    );
  end if;

  if new.assigned_role_id is not null then
    insert into public.notifications (recipient_id, actor_id, notification_type, title, body, task_id, project_id)
    select p.id, actor_user_id, 'task_assigned', 'A task was assigned to your role', new.title, new.id, new.project_id
    from public.project_members pm
    join public.profiles p on p.id = pm.user_id
    where pm.project_id = new.project_id
      and p.custom_role_id = new.assigned_role_id
      and p.id <> actor_user_id;
  end if;

  return new;
end;
$$;

create trigger tasks_notify_assignment
  after insert or update of project_id, assigned_to, assigned_role_id on public.tasks
  for each row execute function public.notify_task_assignment();

create or replace function public.notify_task_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  task_row public.tasks%rowtype;
  project_manager_id uuid;
begin
  select t.* into task_row
  from public.tasks t
  where t.id = new.task_id;

  select p.manager_id into project_manager_id
  from public.projects p
  where p.id = task_row.project_id;

  insert into public.notifications (
    recipient_id, actor_id, notification_type, title, body, task_id, project_id
  )
  select
    recipient.user_id,
    new.user_id,
    case when mention.mentioned_user_id is not null then 'mention' else 'comment' end,
    case when mention.mentioned_user_id is not null then 'You were mentioned in a comment' else 'New comment on a task' end,
    left(new.comment, 200),
    task_row.id,
    task_row.project_id
  from (
    select task_row.created_by as user_id
    union select task_row.assigned_to
    union select task_row.claimed_by
    union select project_manager_id
    union
    select p.id
    from public.project_members pm
    join public.profiles p on p.id = pm.user_id
    where task_row.assigned_role_id is not null
      and pm.project_id = task_row.project_id
      and p.custom_role_id = task_row.assigned_role_id
    union
    select cm.mentioned_user_id
    from public.comment_mentions cm
    where cm.comment_id = new.id
  ) recipient
  left join public.comment_mentions mention
    on mention.comment_id = new.id and mention.mentioned_user_id = recipient.user_id
  where recipient.user_id is not null
    and recipient.user_id <> new.user_id;

  return new;
end;
$$;

create trigger comments_notify_participants
  after insert on public.comments
  for each row execute function public.notify_task_comment();

create or replace function public.create_deadline_alerts()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  insert into public.notifications (
    recipient_id, notification_type, title, body, task_id, project_id, dedupe_key
  )
  select
    current_user_id,
    'deadline',
    'Upcoming task deadline',
    case when task.due_date = current_date then 'Due today: ' else 'Due tomorrow: ' end || task.title,
    task.id,
    task.project_id,
    'deadline:' || task.id::text || ':' || task.due_date::text || ':' || current_user_id::text
  from public.tasks task
  join public.projects project on project.id = task.project_id
  where task.status <> 'completed'
    and task.due_date between current_date and current_date + 1
    and public.can_user_access_task(current_user_id, task.id)
    and (
      task.assigned_to = current_user_id
      or task.claimed_by = current_user_id
      or project.manager_id = current_user_id
      or (
        task.assigned_role_id is not null
        and exists (
          select 1 from public.profiles p
          where p.id = current_user_id and p.custom_role_id = task.assigned_role_id
        )
      )
    )
  on conflict (dedupe_key) do nothing;
end;
$$;

revoke all on function public.guard_notification_update() from public, anon, authenticated;
revoke all on function public.can_user_access_task(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_task_mention_candidates(uuid) from public, anon;
revoke all on function public.notify_task_assignment() from public, anon, authenticated;
revoke all on function public.notify_task_comment() from public, anon, authenticated;
revoke all on function public.add_task_comment(uuid, text, uuid[]) from public, anon;
revoke all on function public.get_team_workload() from public, anon;
revoke all on function public.create_deadline_alerts() from public, anon;
grant execute on function public.add_task_comment(uuid, text, uuid[]) to authenticated;
grant execute on function public.get_task_mention_candidates(uuid) to authenticated;
grant execute on function public.get_team_workload() to authenticated;
grant execute on function public.create_deadline_alerts() to authenticated;

do $$
declare
  publication_covers_all boolean;
begin
  select puballtables into publication_covers_all
  from pg_publication
  where pubname = 'supabase_realtime';

  if publication_covers_all is null then
    execute 'create publication supabase_realtime';
    publication_covers_all := false;
  end if;

  if not publication_covers_all
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;
