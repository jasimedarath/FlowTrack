-- Create two demo users in Supabase Auth first, then run this seed.
-- The first auth user becomes owner; the second becomes member.

with demo_users as (
  select id, email, row_number() over (order by created_at) as rn
  from auth.users
  limit 2
),
owner_user as (
  select id from demo_users where rn = 1
),
member_user as (
  select id from demo_users where rn = 2
),
created_project as (
  insert into public.projects (name, description, owner_id, version)
  select
    'FlowTrack Launch',
    'Demo rollout project with tasks across every status.',
    owner_user.id,
    'v1.0'
  from owner_user
  returning id
),
extra_versions as (
  insert into public.versions (project_id, tag, notes)
  select id, 'v1.1', 'Polish and reporting improvements.' from created_project
  on conflict do nothing
  returning id
),
membership as (
  insert into public.project_members (project_id, user_id, role)
  select created_project.id, member_user.id, 'member'
  from created_project, member_user
  on conflict do nothing
  returning project_id
)
insert into public.tasks (project_id, title, description, status, task_type_key, assignee_id, due_date, version_tag)
select created_project.id, task.title, task.description, task.status, task.task_type_key, task.assignee_id, task.due_date, task.version_tag
from created_project
cross join owner_user
left join member_user on true
cross join lateral (
  values
    ('Define release scope', 'Capture the launch-ready feature list.', 'done', 'epic', owner_user.id, current_date + 2, 'v1.0'),
    ('Build project dashboard', 'Kanban, charts, and version filtering.', 'in_progress', 'story', owner_user.id, current_date + 5, 'v1.0'),
    ('Invite pilot team', 'Add workspace members and set roles.', 'pending', 'technical_task', member_user.id, current_date + 7, 'v1.0'),
    ('Resolve delayed QA cases', 'Review blocked tasks and overdue checks.', 'delayed', 'defect', member_user.id, current_date - 1, 'v1.1')
) as task(title, description, status, task_type_key, assignee_id, due_date, version_tag);
