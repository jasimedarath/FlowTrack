create extension if not exists pgcrypto;

do $$
begin
  create type public.project_role as enum ('owner', 'admin', 'member', 'viewer');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.task_status as enum ('pending', 'in_progress', 'done', 'delayed');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  owner_id uuid not null references auth.users(id) on delete cascade,
  version text default 'v1.0',
  project_key text,
  next_task_number integer not null default 1,
  created_at timestamptz not null default now()
);

create or replace function public.make_project_key(project_name text)
returns text
language plpgsql
immutable
as $$
declare
  words text[];
  word text;
  generated text := '';
begin
  words := regexp_split_to_array(upper(regexp_replace(coalesce(project_name, 'FT'), '[^A-Za-z0-9 ]', ' ', 'g')), '\s+');
  foreach word in array words loop
    if length(word) > 0 then
      generated := generated || left(word, 1);
    end if;
    exit when length(generated) >= 4;
  end loop;

  if length(generated) < 2 then
    generated := upper(left(regexp_replace(coalesce(project_name, 'FT'), '[^A-Za-z0-9]', '', 'g') || 'FT', 4));
  end if;

  return left(nullif(generated, ''), 4);
end;
$$;

alter table public.projects add column if not exists project_key text;
alter table public.projects add column if not exists next_task_number integer not null default 1;

update public.projects
set project_key = public.make_project_key(name)
where project_key is null or length(trim(project_key)) = 0;

alter table public.projects alter column project_key set not null;

create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.project_role not null default 'member',
  primary key (project_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  task_key text,
  task_number integer,
  task_type_key text not null default 'story',
  title text not null,
  description text,
  status public.task_status not null default 'pending',
  assignee_id uuid references auth.users(id) on delete set null,
  due_date date,
  version_tag text,
  acceptance_criteria text,
  fix_version text,
  fix_information text,
  resolution_details text,
  root_cause text,
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_email text not null,
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.tasks add column if not exists task_key text;
alter table public.tasks add column if not exists task_number integer;
alter table public.tasks add column if not exists task_type_key text not null default 'story';
alter table public.tasks add column if not exists acceptance_criteria text;
alter table public.tasks add column if not exists fix_version text;
alter table public.tasks add column if not exists fix_information text;
alter table public.tasks add column if not exists resolution_details text;
alter table public.tasks add column if not exists root_cause text;
alter table public.tasks add column if not exists custom_fields jsonb;

alter table public.tasks
alter column status type text using status::text;

alter table public.tasks
alter column status set default 'pending';

create table if not exists public.versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  tag text not null,
  notes text,
  created_at timestamptz not null default now(),
  unique (project_id, tag)
);

create table if not exists public.project_statuses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  key text not null,
  label text not null,
  color text not null default '#a78bfa',
  position integer not null default 100,
  created_at timestamptz not null default now(),
  unique (project_id, key)
);

create table if not exists public.project_task_types (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  key text not null,
  label text not null,
  color text not null default '#60a5fa',
  position integer not null default 100,
  created_at timestamptz not null default now(),
  unique (project_id, key)
);

create table if not exists public.project_task_fields (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  key text not null,
  label text not null,
  field_type text not null default 'text',
  required boolean not null default false,
  options jsonb,
  position integer not null default 100,
  created_at timestamptz not null default now(),
  unique (project_id, key)
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_project_task_number_unique'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks add constraint tasks_project_task_number_unique unique (project_id, task_number);
  end if;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_project_task_key_unique'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks add constraint tasks_project_task_key_unique unique (project_id, task_key);
  end if;
exception
  when duplicate_object then null;
end $$;

create index if not exists project_members_user_id_idx on public.project_members (user_id);
create index if not exists tasks_project_id_idx on public.tasks (project_id);
create index if not exists tasks_assignee_id_idx on public.tasks (assignee_id);
create index if not exists versions_project_id_idx on public.versions (project_id);
create index if not exists project_statuses_project_id_idx on public.project_statuses (project_id);
create index if not exists project_task_types_project_id_idx on public.project_task_types (project_id);

insert into public.project_statuses (project_id, key, label, color, position)
select p.id, defaults.key, defaults.label, defaults.color, defaults.position
from public.projects p
cross join (
  values
    ('pending', 'Pending', '#a78bfa', 10),
    ('in_progress', 'In Progress', '#60a5fa', 20),
    ('done', 'Done', '#34d399', 30),
    ('delayed', 'Delayed', '#fb7185', 40)
) as defaults(key, label, color, position)
on conflict (project_id, key) do nothing;

insert into public.project_task_types (project_id, key, label, color, position)
select p.id, defaults.key, defaults.label, defaults.color, defaults.position
from public.projects p
cross join (
  values
    ('story', 'Story', '#60a5fa', 10),
    ('defect', 'Defect', '#fb7185', 20),
    ('epic', 'Epic', '#a78bfa', 30),
    ('technical_task', 'Technical Task', '#34d399', 40),
    ('review_task', 'Review Task', '#fbbf24', 50)
) as defaults(key, label, color, position)
on conflict (project_id, key) do nothing;

with numbered as (
  select id, project_id, row_number() over (partition by project_id order by created_at, id)::integer as rn
  from public.tasks
  where task_number is null
)
update public.tasks t
set
  task_number = numbered.rn,
  task_key = p.project_key || '-' || numbered.rn::text
from numbered
join public.projects p on p.id = numbered.project_id
where t.id = numbered.id;

update public.projects p
set next_task_number = greatest(
  coalesce((select max(task_number) + 1 from public.tasks t where t.project_id = p.id), 1),
  p.next_task_number
);

create or replace function public.assign_task_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  project_prefix text;
  next_number integer;
begin
  if new.task_number is null then
    update public.projects
    set next_task_number = next_task_number + 1
    where id = new.project_id
    returning project_key, next_task_number - 1 into project_prefix, next_number;

    new.task_number := next_number;
  else
    select project_key into project_prefix
    from public.projects
    where id = new.project_id;
  end if;

  if new.task_key is null or length(trim(new.task_key)) = 0 then
    new.task_key := project_prefix || '-' || new.task_number::text;
  end if;

  if new.task_type_key is null or length(trim(new.task_type_key)) = 0 then
    new.task_type_key := 'story';
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_assign_identity on public.tasks;
create trigger tasks_assign_identity
before insert on public.tasks
for each row execute function public.assign_task_identity();

create or replace function public.get_project_role(target_project_id uuid)
returns public.project_role
language sql
security definer
set search_path = public
stable
as $$
  select pm.role
  from public.project_members pm
  where pm.project_id = target_project_id
    and pm.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.can_read_project(target_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.get_project_role(target_project_id) is not null;
$$;

create or replace function public.can_edit_tasks(target_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.get_project_role(target_project_id) in ('owner', 'admin', 'member');
$$;

create or replace function public.can_manage_project(target_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.get_project_role(target_project_id) in ('owner', 'admin');
$$;

create or replace function public.is_project_owner(target_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.get_project_role(target_project_id) = 'owner';
$$;

create or replace function public.create_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.project_members (project_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (project_id, user_id) do update set role = 'owner';

  if new.version is not null and length(trim(new.version)) > 0 then
    insert into public.versions (project_id, tag, notes)
    values (new.id, new.version, 'Initial version')
    on conflict do nothing;
  end if;

  insert into public.project_statuses (project_id, key, label, color, position)
  values
    (new.id, 'pending', 'Pending', '#a78bfa', 10),
    (new.id, 'in_progress', 'In Progress', '#60a5fa', 20),
    (new.id, 'done', 'Done', '#34d399', 30),
    (new.id, 'delayed', 'Delayed', '#fb7185', 40)
  on conflict do nothing;

  insert into public.project_task_types (project_id, key, label, color, position)
  values
    (new.id, 'story', 'Story', '#60a5fa', 10),
    (new.id, 'defect', 'Defect', '#fb7185', 20),
    (new.id, 'epic', 'Epic', '#a78bfa', 30),
    (new.id, 'technical_task', 'Technical Task', '#34d399', 40),
    (new.id, 'review_task', 'Review Task', '#fbbf24', 50)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists projects_create_owner_membership on public.projects;
create trigger projects_create_owner_membership
after insert on public.projects
for each row execute function public.create_owner_membership();

create or replace function public.guard_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'owner' and new.role <> 'owner' and auth.uid() <> old.user_id then
    raise exception 'Only an owner can transfer owner role.';
  end if;
  if new.role = 'owner' and auth.uid() <> (select owner_id from public.projects where id = new.project_id) then
    raise exception 'Only the project owner can assign owner role.';
  end if;
  return new;
end;
$$;

drop trigger if exists project_members_guard_owner on public.project_members;
create trigger project_members_guard_owner
before update on public.project_members
for each row execute function public.guard_owner_membership();

create or replace function public.list_project_members(target_project_id uuid)
returns table(project_id uuid, user_id uuid, role public.project_role, email text)
language sql
security definer
set search_path = public, auth
stable
as $$
  select pm.project_id, pm.user_id, pm.role, u.email::text
  from public.project_members pm
  join auth.users u on u.id = pm.user_id
  where pm.project_id = target_project_id
    and public.can_read_project(target_project_id);
$$;

create or replace function public.invite_project_member_by_email(
  target_project_id uuid,
  invite_email text,
  invite_role public.project_role
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  invited_user_id uuid;
begin
  if not public.can_manage_project(target_project_id) then
    raise exception 'Only owners and admins can invite members.';
  end if;

  if invite_role = 'owner' then
    raise exception 'Owner role cannot be assigned through invite.';
  end if;

  select id into invited_user_id
  from auth.users
  where lower(email) = lower(invite_email)
  limit 1;

  if invited_user_id is null then
    raise exception 'No Supabase user found for that email.';
  end if;

  insert into public.project_members (project_id, user_id, role)
  values (target_project_id, invited_user_id, invite_role)
  on conflict (project_id, user_id) do update set role = excluded.role;
end;
$$;

create or replace function public.create_project(
  project_name text,
  project_description text,
  initial_version text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_project_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  insert into public.projects (name, description, owner_id, version, project_key)
  values (
    project_name,
    nullif(project_description, ''),
    auth.uid(),
    nullif(initial_version, ''),
    public.make_project_key(project_name)
  )
  returning id into new_project_id;

  return new_project_id;
end;
$$;

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.versions enable row level security;
alter table public.project_statuses enable row level security;
alter table public.project_task_types enable row level security;
alter table public.project_task_fields enable row level security;

drop policy if exists "Project members can view projects" on public.projects;
create policy "Project members can view projects"
on public.projects for select to authenticated
using (public.can_read_project(id));

drop policy if exists "Users can create owned projects" on public.projects;
create policy "Users can create owned projects"
on public.projects for insert to authenticated
with check (owner_id = auth.uid());

drop policy if exists "Admins can update projects" on public.projects;
create policy "Admins can update projects"
on public.projects for update to authenticated
using (public.can_manage_project(id))
with check (public.can_manage_project(id));

drop policy if exists "Owners can delete projects" on public.projects;
create policy "Owners can delete projects"
on public.projects for delete to authenticated
using (public.is_project_owner(id));

drop policy if exists "Members can view memberships" on public.project_members;
create policy "Members can view memberships"
on public.project_members for select to authenticated
using (public.can_read_project(project_id));

drop policy if exists "Managers can add memberships" on public.project_members;
create policy "Managers can add memberships"
on public.project_members for insert to authenticated
with check (public.can_manage_project(project_id) and role <> 'owner');

drop policy if exists "Managers can update memberships" on public.project_members;
create policy "Managers can update memberships"
on public.project_members for update to authenticated
using (public.can_manage_project(project_id))
with check (public.can_manage_project(project_id) and role <> 'owner');

drop policy if exists "Owners can remove memberships" on public.project_members;
create policy "Owners can remove memberships"
on public.project_members for delete to authenticated
using (public.is_project_owner(project_id) and role <> 'owner');

drop policy if exists "Members can view tasks" on public.tasks;
create policy "Members can view tasks"
on public.tasks for select to authenticated
using (public.can_read_project(project_id));

drop policy if exists "Task editors can create tasks" on public.tasks;
create policy "Task editors can create tasks"
on public.tasks for insert to authenticated
with check (public.can_edit_tasks(project_id));

drop policy if exists "Task editors can update tasks" on public.tasks;
create policy "Task editors can update tasks"
on public.tasks for update to authenticated
using (public.can_edit_tasks(project_id))
with check (public.can_edit_tasks(project_id));

drop policy if exists "Task editors can delete tasks" on public.tasks;
create policy "Task editors can delete tasks"
on public.tasks for delete to authenticated
using (public.can_edit_tasks(project_id));

drop policy if exists "Members can view versions" on public.versions;
create policy "Members can view versions"
on public.versions for select to authenticated
using (public.can_read_project(project_id));

drop policy if exists "Managers can create versions" on public.versions;
create policy "Managers can create versions"
on public.versions for insert to authenticated
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can update versions" on public.versions;
create policy "Managers can update versions"
on public.versions for update to authenticated
using (public.can_manage_project(project_id))
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can delete versions" on public.versions;
create policy "Managers can delete versions"
on public.versions for delete to authenticated
using (public.can_manage_project(project_id));

drop policy if exists "Members can view statuses" on public.project_statuses;
create policy "Members can view statuses"
on public.project_statuses for select to authenticated
using (public.can_read_project(project_id));

drop policy if exists "Managers can create statuses" on public.project_statuses;
create policy "Managers can create statuses"
on public.project_statuses for insert to authenticated
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can update statuses" on public.project_statuses;
create policy "Managers can update statuses"
on public.project_statuses for update to authenticated
using (public.can_manage_project(project_id))
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can delete statuses" on public.project_statuses;
create policy "Managers can delete statuses"
on public.project_statuses for delete to authenticated
using (public.can_manage_project(project_id));

drop policy if exists "Members can view task types" on public.project_task_types;
create policy "Members can view task types"
on public.project_task_types for select to authenticated
using (public.can_read_project(project_id));

drop policy if exists "Managers can create task types" on public.project_task_types;
create policy "Managers can create task types"
on public.project_task_types for insert to authenticated
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can update task types" on public.project_task_types;
create policy "Managers can update task types"
on public.project_task_types for update to authenticated
using (public.can_manage_project(project_id))
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can delete task types" on public.project_task_types;
create policy "Managers can delete task types"
on public.project_task_types for delete to authenticated
using (public.can_manage_project(project_id));

drop policy if exists "Members can view task fields" on public.project_task_fields;
create policy "Members can view task fields"
on public.project_task_fields for select to authenticated
using (public.can_read_project(project_id));

drop policy if exists "Managers can create task fields" on public.project_task_fields;
create policy "Managers can create task fields"
on public.project_task_fields for insert to authenticated
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can update task fields" on public.project_task_fields;
create policy "Managers can update task fields"
on public.project_task_fields for update to authenticated
using (public.can_manage_project(project_id))
with check (public.can_manage_project(project_id));

drop policy if exists "Managers can delete task fields" on public.project_task_fields;
create policy "Managers can delete task fields"
on public.project_task_fields for delete to authenticated
using (public.can_manage_project(project_id));

alter table public.comments enable row level security;

drop policy if exists "Members can view comments" on public.comments;
create policy "Members can view comments"
on public.comments for select to authenticated
using (
  exists (
    select 1
    from public.tasks t
    where t.id = public.comments.task_id
      and public.can_read_project(t.project_id)
  )
);

drop policy if exists "Members can create comments" on public.comments;
create policy "Members can create comments"
on public.comments for insert to authenticated
with check (
  exists (
    select 1
    from public.tasks t
    where t.id = public.comments.task_id
      and public.can_read_project(t.project_id)
  )
);
