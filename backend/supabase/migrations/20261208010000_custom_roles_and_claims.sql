create table public.custom_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (
    char_length(trim(name)) between 2 and 50
    and lower(trim(name)) not in ('admin', 'administrator', 'manager', 'project manager', 'developer')
  ),
  description text not null default '' check (char_length(description) <= 500),
  permissions text[] not null default '{}',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_roles_permissions_check check (
    permissions <@ array[
      'projects.view',
      'team.view',
      'tasks.view',
      'tasks.create',
      'tasks.manage',
      'tasks.delete',
      'tasks.assign',
      'tasks.claim',
      'tasks.update_status',
      'comments.create',
      'comments.delete',
      'attachments.upload',
      'attachments.delete'
    ]::text[]
  ),
  constraint custom_roles_permission_dependencies_check check (
    (not ('tasks.view' = any(permissions)) or 'projects.view' = any(permissions))
    and (not ('tasks.create' = any(permissions)) or ('tasks.view' = any(permissions) and 'tasks.manage' = any(permissions)))
    and (not ('tasks.manage' = any(permissions)) or 'tasks.view' = any(permissions))
    and (not ('tasks.delete' = any(permissions)) or 'tasks.manage' = any(permissions))
    and (not ('tasks.assign' = any(permissions)) or ('tasks.manage' = any(permissions) and 'team.view' = any(permissions)))
    and (not ('tasks.claim' = any(permissions)) or ('tasks.view' = any(permissions) and 'tasks.update_status' = any(permissions)))
    and (not ('tasks.update_status' = any(permissions)) or 'tasks.view' = any(permissions))
    and (not ('comments.create' = any(permissions)) or 'tasks.view' = any(permissions))
    and (not ('comments.delete' = any(permissions)) or 'tasks.view' = any(permissions))
    and (not ('attachments.upload' = any(permissions)) or 'tasks.view' = any(permissions))
    and (not ('attachments.delete' = any(permissions)) or 'tasks.view' = any(permissions))
  )
);

create unique index custom_roles_name_lower_idx on public.custom_roles (lower(name));

alter table public.profiles
  add column custom_role_id uuid references public.custom_roles(id) on delete restrict,
  add constraint profiles_custom_role_requires_developer_check
    check (custom_role_id is null or role = 'developer');

create index profiles_custom_role_id_idx on public.profiles(custom_role_id) where custom_role_id is not null;

alter table public.tasks
  add column assigned_role_id uuid references public.custom_roles(id) on delete restrict,
  add column claimed_by uuid references public.profiles(id) on delete set null,
  add constraint tasks_single_assignee_check check (assigned_to is null or assigned_role_id is null),
  add constraint tasks_claim_requires_role_check check (claimed_by is null or assigned_role_id is not null);

create index tasks_assigned_role_claimed_idx on public.tasks(assigned_role_id, claimed_by) where assigned_role_id is not null;

alter table public.custom_roles enable row level security;

grant select, insert, update, delete on public.custom_roles to authenticated;

create policy "custom_roles_select_authenticated" on public.custom_roles
  for select to authenticated using (true);
create policy "custom_roles_insert_admin" on public.custom_roles
  for insert to authenticated with check (public.is_admin() and created_by = (select auth.uid()));
create policy "custom_roles_update_admin" on public.custom_roles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "custom_roles_delete_admin" on public.custom_roles
  for delete to authenticated using (public.is_admin());

create or replace function public.role_has_permission_for(
  target_role public.app_role,
  target_custom_role uuid,
  permission_key text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when target_role = 'admin' then true
    when target_custom_role is not null then exists (
      select 1
      from public.custom_roles cr
      where cr.id = target_custom_role
        and permission_key = any(cr.permissions)
    )
    when target_role = 'manager' then permission_key = any(array[
      'projects.view',
      'team.view',
      'tasks.view',
      'tasks.create',
      'tasks.manage',
      'tasks.delete',
      'tasks.assign',
      'tasks.update_status',
      'comments.create',
      'comments.delete',
      'attachments.upload',
      'attachments.delete'
    ]::text[])
    when target_role = 'developer' then permission_key = any(array[
      'projects.view',
      'team.view',
      'tasks.view',
      'tasks.claim',
      'tasks.update_status',
      'comments.create',
      'attachments.upload'
    ]::text[])
    else false
  end;
$$;

create or replace function public.role_has_permission(target_user uuid, permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select public.role_has_permission_for(p.role, p.custom_role_id, permission_key)
    from public.profiles p
    where p.id = target_user
  ), false);
$$;

create or replace function public.has_permission(permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.role_has_permission((select auth.uid()), permission_key);
$$;

create or replace function public.can_access_project(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
    or (
      public.has_permission('projects.view')
      and (
        exists (select 1 from public.projects p where p.id = target_project and p.manager_id = (select auth.uid()))
        or exists (select 1 from public.project_members pm where pm.project_id = target_project and pm.user_id = (select auth.uid()))
      )
    );
$$;

create or replace function public.can_manage_project(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
    or (
      public.has_permission('tasks.manage')
      and public.can_access_project(target_project)
    );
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
    where t.id = target_task
      and (
        public.is_admin()
        or (
          public.has_permission('tasks.view')
          and (
            public.can_manage_project(t.project_id)
            or (
              exists (
                select 1
                from public.project_members pm
                where pm.project_id = t.project_id
                  and pm.user_id = (select auth.uid())
              )
              and (
                t.assigned_to = (select auth.uid())
                or t.assigned_role_id = (
                  select p.custom_role_id from public.profiles p where p.id = (select auth.uid())
                )
              )
            )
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
    or (
      public.has_permission('team.view')
      and exists (
        select 1
        from public.project_members target_member
        join public.projects p on p.id = target_member.project_id
        where target_member.user_id = target_user
          and (
            p.manager_id = (select auth.uid())
            or exists (
              select 1
              from public.project_members viewer_member
              where viewer_member.project_id = p.id
                and viewer_member.user_id = (select auth.uid())
            )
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
  select public.role_has_permission(target_user, 'tasks.update_status');
$$;

revoke all on function public.role_has_permission_for(public.app_role, uuid, text) from public;
revoke all on function public.role_has_permission(uuid, text) from public;
revoke all on function public.has_permission(text) from public;
revoke all on function public.can_access_project(uuid) from public;
revoke all on function public.can_manage_project(uuid) from public;
revoke all on function public.can_access_task(uuid) from public;
revoke all on function public.can_view_profile(uuid) from public;
revoke all on function public.is_developer(uuid) from public;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.can_access_project(uuid) to authenticated;
grant execute on function public.can_manage_project(uuid) to authenticated;
grant execute on function public.can_access_task(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;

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
    if (new.role is distinct from old.role or new.custom_role_id is distinct from old.custom_role_id)
      and not public.is_admin() then
      raise exception 'Only an administrator can change a user role.' using errcode = '42501';
    end if;
  end if;

  if new.custom_role_id is not null and new.role <> 'developer' then
    raise exception 'Custom roles can only replace the default developer role.' using errcode = '23514';
  end if;

  if auth.uid() is not null
    and old.role = 'admin'
    and new.role <> 'admin'
    and not exists (select 1 from public.profiles where role = 'admin' and id <> old.id) then
    raise exception 'The last administrator cannot be demoted.' using errcode = '23514';
  end if;

  if (new.role is distinct from old.role or new.custom_role_id is distinct from old.custom_role_id) then
    if exists (select 1 from public.projects where manager_id = old.id)
      and not public.role_has_permission_for(new.role, new.custom_role_id, 'tasks.manage') then
      raise exception 'Reassign this user''s managed projects before removing task-management access.' using errcode = '23514';
    end if;
    if exists (select 1 from public.tasks where assigned_to = old.id)
      and not public.role_has_permission_for(new.role, new.custom_role_id, 'tasks.update_status') then
      raise exception 'Reassign this user''s tasks before removing task-update access.' using errcode = '23514';
    end if;
    update public.tasks set claimed_by = null where claimed_by = old.id;
  end if;
  return new;
end;
$$;

create or replace function public.validate_project_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = new.user_id
      and (
        public.role_has_permission_for(p.role, p.custom_role_id, 'projects.view')
        or exists (
          select 1 from public.projects project
          where project.id = new.project_id and project.manager_id = p.id
        )
      )
  ) then
    raise exception 'Project members must have permission to view projects.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.guard_task_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_custom_role uuid;
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if new.id is distinct from old.id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Task identity, creator, and creation time cannot be changed.' using errcode = '42501';
  end if;

  if public.can_manage_project(old.project_id) then
    if new.claimed_by is distinct from old.claimed_by
      and new.claimed_by is not null
      and (
        new.claimed_by <> (select auth.uid())
        or new.assigned_role_id is distinct from (select p.custom_role_id from public.profiles p where p.id = (select auth.uid()))
        or not public.has_permission('tasks.claim')
      ) then
      raise exception 'Only an eligible role member can claim a task.' using errcode = '42501';
    end if;
    if (new.assigned_to is distinct from old.assigned_to
      or new.assigned_role_id is distinct from old.assigned_role_id)
      and not public.has_permission('tasks.assign') then
      raise exception 'Your role cannot assign tasks.' using errcode = '42501';
    end if;
    return new;
  end if;

  select p.custom_role_id into current_custom_role
  from public.profiles p
  where p.id = (select auth.uid());

  if old.assigned_to = (select auth.uid())
    and public.has_permission('tasks.update_status')
    and (to_jsonb(new) - 'status' - 'updated_at')
      is not distinct from (to_jsonb(old) - 'status' - 'updated_at') then
    return new;
  end if;

  if old.assigned_role_id = current_custom_role
    and public.has_permission('tasks.claim')
    and public.has_permission('tasks.update_status')
    and old.claimed_by is null
    and new.claimed_by = (select auth.uid())
    and (to_jsonb(new) - 'claimed_by' - 'updated_at')
      is not distinct from (to_jsonb(old) - 'claimed_by' - 'updated_at') then
    return new;
  end if;

  if old.assigned_role_id = current_custom_role
    and public.has_permission('tasks.claim')
    and public.has_permission('tasks.update_status')
    and old.claimed_by = (select auth.uid())
    and (new.claimed_by = (select auth.uid()) or new.claimed_by is null)
    and (to_jsonb(new) - 'claimed_by' - 'status' - 'updated_at')
      is not distinct from (to_jsonb(old) - 'claimed_by' - 'status' - 'updated_at') then
    return new;
  end if;

  raise exception 'You may only claim your role tasks or update the status of tasks assigned to you.' using errcode = '42501';
end;
$$;

create or replace function public.validate_task_assignment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.assigned_to is not null then
    if not exists (
      select 1
      from public.profiles p
      where p.id = new.assigned_to
        and public.role_has_permission_for(p.role, p.custom_role_id, 'tasks.update_status')
    ) then
      raise exception 'The selected user cannot update task status.' using errcode = '23514';
    end if;
    if not exists (
      select 1 from public.project_members pm
      where pm.project_id = new.project_id and pm.user_id = new.assigned_to
    ) then
      raise exception 'The selected user must be a member of the task project.' using errcode = '23514';
    end if;
  end if;

  if new.assigned_role_id is not null and not exists (
    select 1
    from public.custom_roles cr
    where cr.id = new.assigned_role_id
      and 'tasks.claim' = any(cr.permissions)
      and 'tasks.update_status' = any(cr.permissions)
  ) then
    raise exception 'The selected role must be allowed to claim and update tasks.' using errcode = '23514';
  end if;

  if new.claimed_by is not null and not exists (
    select 1
    from public.profiles p
    join public.project_members pm on pm.user_id = p.id and pm.project_id = new.project_id
    where p.id = new.claimed_by
      and p.custom_role_id = new.assigned_role_id
      and public.role_has_permission_for(p.role, p.custom_role_id, 'tasks.claim')
      and public.role_has_permission_for(p.role, p.custom_role_id, 'tasks.update_status')
  ) then
    raise exception 'A role task can only be claimed by an eligible project member.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_validate_assignment on public.tasks;
create trigger tasks_validate_assignment
  before insert or update of project_id, assigned_to, assigned_role_id, claimed_by on public.tasks
  for each row execute function public.validate_task_assignment();

create or replace function public.release_claims_for_removed_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.tasks
  set claimed_by = null
  where project_id = old.project_id and claimed_by = old.user_id;
  return old;
end;
$$;

drop trigger if exists project_members_release_claims on public.project_members;
create trigger project_members_release_claims
  after delete on public.project_members
  for each row execute function public.release_claims_for_removed_member();

create or replace function public.claim_role_task(target_task uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_custom_role uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select p.custom_role_id into current_custom_role
  from public.profiles p
  where p.id = (select auth.uid());

  if current_custom_role is null
    or not public.has_permission('tasks.claim')
    or not public.has_permission('tasks.update_status') then
    raise exception 'Your role cannot claim role-assigned tasks.' using errcode = '42501';
  end if;

  update public.tasks t
  set claimed_by = (select auth.uid())
  where t.id = target_task
    and t.assigned_role_id = current_custom_role
    and t.claimed_by is null
    and exists (
      select 1 from public.project_members pm
      where pm.project_id = t.project_id and pm.user_id = (select auth.uid())
    );

  if not found then
    raise exception 'This task is no longer available for your role to claim.' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.claim_role_task(uuid) from public;
grant execute on function public.claim_role_task(uuid) to authenticated;

drop policy if exists "profiles_select_authorized" on public.profiles;
create policy "profiles_select_authorized" on public.profiles
  for select to authenticated using (public.can_view_profile(id));

drop policy if exists "projects_select_members" on public.projects;
create policy "projects_select_members" on public.projects
  for select to authenticated using (public.can_access_project(id));

drop policy if exists "project_members_select_related" on public.project_members;
create policy "project_members_select_related" on public.project_members
  for select to authenticated using (
    public.is_admin()
    or user_id = (select auth.uid())
    or public.can_manage_project(project_id)
  );

drop policy if exists "tasks_select_assigned_or_managed" on public.tasks;
create policy "tasks_select_assigned_or_managed" on public.tasks
  for select to authenticated using (public.can_access_task(id));

drop policy if exists "tasks_insert_project_manager" on public.tasks;
create policy "tasks_insert_project_manager" on public.tasks
  for insert to authenticated with check (
    public.has_permission('tasks.create')
    and public.can_manage_project(project_id)
    and created_by = (select auth.uid())
    and (assigned_to is null or (
      public.has_permission('tasks.assign')
      and
      public.is_developer(assigned_to)
      and exists (
        select 1 from public.project_members pm
        where pm.project_id = tasks.project_id and pm.user_id = tasks.assigned_to
      )
    ))
    and (assigned_role_id is null or (
      public.has_permission('tasks.assign')
      and exists (
        select 1 from public.custom_roles cr
        where cr.id = tasks.assigned_role_id
          and 'tasks.claim' = any(cr.permissions)
          and 'tasks.update_status' = any(cr.permissions)
      )
    ))
  );

drop policy if exists "tasks_update_assigned_or_managed" on public.tasks;
create policy "tasks_update_assigned_or_managed" on public.tasks
  for update to authenticated
  using (
    (public.can_manage_project(project_id) and public.has_permission('tasks.manage'))
    or (
      public.can_access_task(id)
      and public.has_permission('tasks.update_status')
      and (
        assigned_to = (select auth.uid())
        or (
          assigned_role_id = (select p.custom_role_id from public.profiles p where p.id = (select auth.uid()))
          and (claimed_by = (select auth.uid()) or claimed_by is null)
        )
      )
    )
  )
  with check (
    (public.can_manage_project(project_id) and public.has_permission('tasks.manage'))
    or (
      public.has_permission('tasks.update_status')
      and public.can_access_task(id)
      and (
        (assigned_to = (select auth.uid()) and assigned_role_id is null)
        or (
          assigned_role_id = (select p.custom_role_id from public.profiles p where p.id = (select auth.uid()))
          and (claimed_by = (select auth.uid()) or claimed_by is null)
        )
      )
    )
  );

drop policy if exists "tasks_delete_project_manager" on public.tasks;
create policy "tasks_delete_project_manager" on public.tasks
  for delete to authenticated using (
    public.has_permission('tasks.delete')
    and public.can_manage_project(project_id)
  );

drop policy if exists "comments_insert_task_access" on public.comments;
create policy "comments_insert_task_access" on public.comments
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and public.has_permission('comments.create')
    and public.can_access_task(task_id)
  );

drop policy if exists "comments_delete_author_or_admin" on public.comments;
create policy "comments_delete_author_or_admin" on public.comments
  for delete to authenticated using (
    user_id = (select auth.uid())
    or (
      public.has_permission('comments.delete')
      and public.can_access_project((select project_id from public.tasks where id = comments.task_id))
    )
  );

drop policy if exists "attachments_insert_task_access" on public.attachments;
create policy "attachments_insert_task_access" on public.attachments
  for insert to authenticated with check (
    uploaded_by = (select auth.uid())
    and public.has_permission('attachments.upload')
    and public.can_access_task(task_id)
  );

drop policy if exists "attachments_delete_uploader_or_manager" on public.attachments;
create policy "attachments_delete_uploader_or_manager" on public.attachments
  for delete to authenticated using (
    uploaded_by = (select auth.uid())
    or (
      public.has_permission('attachments.delete')
      and public.can_access_project((select project_id from public.tasks where id = attachments.task_id))
    )
  );

drop policy if exists "task_attachment_insert_authorized" on storage.objects;
create policy "task_attachment_insert_authorized" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'task-attachments'
    and array_length(storage.foldername(name), 1) = 1
    and public.has_permission('attachments.upload')
    and public.can_access_task((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "task_attachment_delete_authorized" on storage.objects;
create policy "task_attachment_delete_authorized" on storage.objects
  for delete to authenticated using (
    bucket_id = 'task-attachments'
    and (
      exists (
        select 1
        from public.attachments a
        where a.file_url = storage.objects.name
          and a.uploaded_by = (select auth.uid())
      )
      or (
        public.has_permission('attachments.delete')
        and public.can_access_project((
          select t.project_id
          from public.attachments a
          join public.tasks t on t.id = a.task_id
          where a.file_url = storage.objects.name
        ))
      )
    )
  );
