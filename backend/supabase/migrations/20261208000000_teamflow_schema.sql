create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('admin', 'manager', 'developer');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.project_status as enum ('planning', 'active', 'completed', 'on_hold');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.task_status as enum ('todo', 'in_progress', 'review', 'completed');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 100),
  email text not null unique,
  role public.app_role not null default 'developer',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_name text not null check (char_length(trim(project_name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  created_by uuid not null references public.profiles(id),
  manager_id uuid not null references public.profiles(id),
  start_date date,
  deadline date,
  status public.project_status not null default 'planning',
  created_at timestamptz not null default now(),
  check (deadline is null or start_date is null or deadline >= start_date)
);

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text check (description is null or char_length(description) <= 3000),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'todo',
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment text not null check (char_length(trim(comment)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  file_url text not null,
  created_at timestamptz not null default now()
);

create index if not exists projects_manager_id_idx on public.projects(manager_id);
create index if not exists projects_created_by_idx on public.projects(created_by);
create index if not exists project_members_user_project_idx on public.project_members(user_id, project_id);
create index if not exists tasks_project_status_idx on public.tasks(project_id, status);
create index if not exists tasks_assigned_status_idx on public.tasks(assigned_to, status);
create index if not exists tasks_created_by_idx on public.tasks(created_by);
create index if not exists tasks_due_date_idx on public.tasks(due_date) where due_date is not null;
create index if not exists comments_task_created_idx on public.comments(task_id, created_at);
create index if not exists comments_user_id_idx on public.comments(user_id);
create index if not exists attachments_task_created_idx on public.attachments(task_id, created_at);
create index if not exists attachments_uploaded_by_idx on public.attachments(uploaded_by);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin');
$$;

create or replace function public.can_access_project(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
    or exists (select 1 from public.projects p where p.id = target_project and p.manager_id = (select auth.uid()))
    or exists (select 1 from public.project_members pm where pm.project_id = target_project and pm.user_id = (select auth.uid()));
$$;

create or replace function public.can_manage_project(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
    or exists (select 1 from public.projects p where p.id = target_project and p.manager_id = (select auth.uid()));
$$;

create or replace function public.can_access_task(target_task uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.tasks t
    join public.projects p on p.id = t.project_id
    where t.id = target_task
      and (
        public.is_admin()
        or p.manager_id = (select auth.uid())
        or (
          t.assigned_to = (select auth.uid())
          and exists (
            select 1 from public.project_members pm
            where pm.project_id = t.project_id and pm.user_id = (select auth.uid())
          )
        )
      )
  );
$$;

create or replace function public.can_view_profile(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select target_user = (select auth.uid())
    or public.is_admin()
    or exists (
      select 1
      from public.project_members target_member
      join public.projects p on p.id = target_member.project_id
      where target_member.user_id = target_user
        and (
          p.manager_id = (select auth.uid())
          or exists (
            select 1 from public.project_members viewer_member
            where viewer_member.project_id = p.id and viewer_member.user_id = (select auth.uid())
          )
        )
    );
$$;

create or replace function public.is_developer(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.profiles p where p.id = target_user and p.role = 'developer');
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.can_access_project(uuid) from public;
revoke all on function public.can_manage_project(uuid) from public;
revoke all on function public.can_access_task(uuid) from public;
revoke all on function public.can_view_profile(uuid) from public;
revoke all on function public.is_developer(uuid) from public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_access_project(uuid) to authenticated;
grant execute on function public.can_manage_project(uuid) to authenticated;
grant execute on function public.can_access_task(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.is_developer(uuid) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    'developer'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    if new.id is distinct from old.id
      or new.email is distinct from old.email
      or new.created_at is distinct from old.created_at then
      raise exception 'Profile identity and email fields cannot be changed directly.' using errcode = '42501';
    end if;
    if new.role is distinct from old.role and not public.is_admin() then
      raise exception 'Only an administrator can change a user''s role.' using errcode = '42501';
    end if;
    if new.role is distinct from old.role and new.role <> 'developer' then
      if exists (select 1 from public.tasks where assigned_to = old.id) then
        raise exception 'Reassign this user''s tasks before changing them from the developer role.' using errcode = '23514';
      end if;
      delete from public.project_members member
      using public.projects project
      where member.project_id = project.id
        and member.user_id = old.id
        and project.manager_id <> old.id;
    end if;
  end if;
  if new.role is distinct from old.role
    and new.role <> 'manager'
    and exists (select 1 from public.projects where manager_id = old.id) then
    raise exception 'Reassign this user''s managed projects before removing the manager role.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

create or replace function public.add_project_manager_as_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.project_members (project_id, user_id) values (new.id, new.manager_id)
  on conflict (project_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists projects_add_manager_member on public.projects;
create trigger projects_add_manager_member
  after insert on public.projects
  for each row execute function public.add_project_manager_as_member();

create or replace function public.sync_project_manager_members()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.manager_id is distinct from old.manager_id then
    delete from public.project_members
    where project_id = new.id and user_id = old.manager_id;
    insert into public.project_members (project_id, user_id)
    values (new.id, new.manager_id)
    on conflict (project_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_sync_manager_member on public.projects;
create trigger projects_sync_manager_member
  after update of manager_id on public.projects
  for each row execute function public.sync_project_manager_members();

create or replace function public.validate_project_manager()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.profiles where id = new.manager_id and role = 'manager') then
    raise exception 'The assigned project owner must have the manager role.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists projects_manager_role_check on public.projects;
create trigger projects_manager_role_check
  before insert or update of manager_id on public.projects
  for each row execute function public.validate_project_manager();

create or replace function public.guard_project_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and (
    new.id is distinct from old.id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Project identity and creator fields cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists projects_guard_update on public.projects;
create trigger projects_guard_update
  before update on public.projects
  for each row execute function public.guard_project_update();

create or replace function public.validate_project_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.profiles p
    join public.projects project on project.id = new.project_id
    where p.id = new.user_id and (p.role = 'developer' or project.manager_id = p.id)
  ) then
    raise exception 'Project members must be developers or the assigned manager.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists project_members_role_check on public.project_members;
create trigger project_members_role_check
  before insert or update on public.project_members
  for each row execute function public.validate_project_member();

create or replace function public.set_task_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_task_updated_at();

create or replace function public.guard_task_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and (
    new.id is distinct from old.id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Task identity, creator, and creation time cannot be changed.' using errcode = '42501';
  end if;
  if auth.uid() is not null and not public.is_admin() and not public.can_manage_project(old.project_id) then
    if old.assigned_to is distinct from auth.uid()
      or (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
      raise exception 'Developers may only change the status of tasks assigned to them.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_guard_update on public.tasks;
create trigger tasks_guard_update
  before update on public.tasks
  for each row execute function public.guard_task_update();

create or replace function public.guard_comment_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'Comments must be created for the signed-in user.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_guard_insert on public.comments;
create trigger comments_guard_insert
  before insert on public.comments
  for each row execute function public.guard_comment_insert();

create or replace function public.guard_attachment_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and new.uploaded_by is distinct from auth.uid() then
    raise exception 'Attachments must be uploaded by the signed-in user.' using errcode = '42501';
  end if;
  if split_part(new.file_url, '/', 1) is distinct from new.task_id::text then
    raise exception 'Attachment storage path must be scoped to its task.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists attachments_guard_insert on public.attachments;
create trigger attachments_guard_insert
  before insert on public.attachments
  for each row execute function public.guard_attachment_insert();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.comments enable row level security;
alter table public.attachments enable row level security;

drop policy if exists "profiles_select_authorized" on public.profiles;
create policy "profiles_select_authorized" on public.profiles
  for select to authenticated using (public.can_view_profile(id));
drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

drop policy if exists "projects_select_members" on public.projects;
create policy "projects_select_members" on public.projects
  for select to authenticated using (public.can_access_project(id));
drop policy if exists "projects_insert_admin" on public.projects;
create policy "projects_insert_admin" on public.projects
  for insert to authenticated with check (public.is_admin() and created_by = (select auth.uid()));
drop policy if exists "projects_update_admin" on public.projects;
create policy "projects_update_admin" on public.projects
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "projects_delete_admin" on public.projects;
create policy "projects_delete_admin" on public.projects
  for delete to authenticated using (public.is_admin());

drop policy if exists "project_members_select_related" on public.project_members;
create policy "project_members_select_related" on public.project_members
  for select to authenticated using (
    public.is_admin()
    or user_id = (select auth.uid())
    or public.can_manage_project(project_id)
  );
drop policy if exists "project_members_insert_admin" on public.project_members;
create policy "project_members_insert_admin" on public.project_members
  for insert to authenticated with check (public.is_admin());
drop policy if exists "project_members_delete_admin" on public.project_members;
create policy "project_members_delete_admin" on public.project_members
  for delete to authenticated using (public.is_admin());

drop policy if exists "tasks_select_assigned_or_managed" on public.tasks;
create policy "tasks_select_assigned_or_managed" on public.tasks
  for select to authenticated using (public.can_access_task(id));
drop policy if exists "tasks_insert_project_manager" on public.tasks;
create policy "tasks_insert_project_manager" on public.tasks
  for insert to authenticated with check (
    public.can_manage_project(project_id) and created_by = (select auth.uid())
    and (assigned_to is null or (
      public.is_developer(assigned_to)
      and exists (select 1 from public.project_members pm where pm.project_id = tasks.project_id and pm.user_id = tasks.assigned_to)
    ))
  );
drop policy if exists "tasks_update_assigned_or_managed" on public.tasks;
create policy "tasks_update_assigned_or_managed" on public.tasks
  for update to authenticated using (public.can_manage_project(project_id) or assigned_to = (select auth.uid()))
  with check (
    (public.can_manage_project(project_id) and (
      assigned_to is null
      or (
        public.is_developer(assigned_to)
        and exists (select 1 from public.project_members pm where pm.project_id = tasks.project_id and pm.user_id = tasks.assigned_to)
      )
    ))
    or assigned_to = (select auth.uid())
  );
drop policy if exists "tasks_delete_project_manager" on public.tasks;
create policy "tasks_delete_project_manager" on public.tasks
  for delete to authenticated using (public.can_manage_project(project_id));

drop policy if exists "comments_select_task_access" on public.comments;
create policy "comments_select_task_access" on public.comments
  for select to authenticated using (public.can_access_task(task_id));
drop policy if exists "comments_insert_task_access" on public.comments;
create policy "comments_insert_task_access" on public.comments
  for insert to authenticated with check (user_id = (select auth.uid()) and public.can_access_task(task_id));
drop policy if exists "comments_delete_author_or_admin" on public.comments;
create policy "comments_delete_author_or_admin" on public.comments
  for delete to authenticated using (user_id = (select auth.uid()) or public.can_manage_project((select project_id from public.tasks where id = comments.task_id)));

drop policy if exists "attachments_select_task_access" on public.attachments;
create policy "attachments_select_task_access" on public.attachments
  for select to authenticated using (public.can_access_task(task_id));
drop policy if exists "attachments_insert_task_access" on public.attachments;
create policy "attachments_insert_task_access" on public.attachments
  for insert to authenticated with check (uploaded_by = (select auth.uid()) and public.can_access_task(task_id));
drop policy if exists "attachments_delete_uploader_or_manager" on public.attachments;
create policy "attachments_delete_uploader_or_manager" on public.attachments
  for delete to authenticated using (uploaded_by = (select auth.uid()) or public.can_manage_project((select project_id from public.tasks where id = attachments.task_id)));

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, delete on public.project_members to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, delete on public.comments to authenticated;
grant select, insert, delete on public.attachments to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-attachments',
  'task-attachments',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'text/plain', 'application/zip', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "task_attachment_select_authorized" on storage.objects;
create policy "task_attachment_select_authorized" on storage.objects
  for select to authenticated using (
    bucket_id = 'task-attachments'
    and public.can_access_task((storage.foldername(name))[1]::uuid)
  );
drop policy if exists "task_attachment_insert_authorized" on storage.objects;
create policy "task_attachment_insert_authorized" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'task-attachments'
    and array_length(storage.foldername(name), 1) = 1
    and public.can_access_task((storage.foldername(name))[1]::uuid)
  );
drop policy if exists "task_attachment_delete_authorized" on storage.objects;
create policy "task_attachment_delete_authorized" on storage.objects
  for delete to authenticated using (
    bucket_id = 'task-attachments'
    and public.can_access_task((storage.foldername(name))[1]::uuid)
  );

-- After registering the first account, promote it once from the Supabase SQL editor:
-- update public.profiles set role = 'admin' where email = 'you@yourcompany.com';
