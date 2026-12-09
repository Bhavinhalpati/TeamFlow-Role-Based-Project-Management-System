create table public.built_in_role_permissions (
  role public.app_role primary key check (role in ('manager', 'developer')),
  permissions text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint built_in_role_permissions_allowed_check check (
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
  constraint built_in_role_permissions_dependencies_check check (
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

insert into public.built_in_role_permissions (role, permissions) values
  ('manager', array[
    'projects.view', 'team.view', 'tasks.view', 'tasks.create', 'tasks.manage',
    'tasks.delete', 'tasks.assign', 'tasks.update_status', 'comments.create',
    'comments.delete', 'attachments.upload', 'attachments.delete'
  ]::text[]),
  ('developer', array[
    'projects.view', 'team.view', 'tasks.view', 'tasks.claim', 'tasks.update_status',
    'comments.create', 'attachments.upload'
  ]::text[])
on conflict (role) do nothing;

alter table public.built_in_role_permissions enable row level security;
grant select on public.built_in_role_permissions to authenticated;
grant update (permissions) on public.built_in_role_permissions to authenticated;

create policy "built_in_role_permissions_select_authenticated"
  on public.built_in_role_permissions for select to authenticated using (true);
create policy "built_in_role_permissions_update_admin"
  on public.built_in_role_permissions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.touch_built_in_role_permissions_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger built_in_role_permissions_touch_updated_at
  before update on public.built_in_role_permissions
  for each row execute function public.touch_built_in_role_permissions_updated_at();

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
      select 1 from public.custom_roles cr
      where cr.id = target_custom_role
        and permission_key = any(cr.permissions)
    )
    else exists (
      select 1 from public.built_in_role_permissions role_permissions
      where role_permissions.role = target_role
        and permission_key = any(role_permissions.permissions)
    )
  end;
$$;

-- Keep role identity checks separate from permissions. A manager may be granted
-- the same task-status permission without becoming a developer.
create or replace function public.is_developer(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = target_user and role = 'developer'
  );
$$;
