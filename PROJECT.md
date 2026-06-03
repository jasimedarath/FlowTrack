# FlowTrack

FlowTrack is a dark-mode project tracking app inspired by JIRA and Trello. It tracks projects, tasks, versions, status flow, and project-level team roles.

## Stack

- Next.js 14 App Router
- React 18
- Supabase Auth, Postgres, RLS, RPC helpers
- Tailwind CSS
- Recharts
- Vercel deployment

## Database

- `projects`: `id`, `name`, `description`, `owner_id`, `version`, `created_at`
- `project_members`: `project_id`, `user_id`, `role`
- `tasks`: `id`, `project_id`, `title`, `description`, `status`, `assignee_id`, `due_date`, `version_tag`, `created_at`
- `versions`: `id`, `project_id`, `tag`, `notes`, `created_at`
- `project_statuses`: `id`, `project_id`, `key`, `label`, `color`, `position`, `created_at`

Supabase Auth owns users in `auth.users`. The schema includes RPC helpers:

- `list_project_members(target_project_id)`
- `invite_project_member_by_email(target_project_id, invite_email, invite_role)`

## Pages

- `/login`: email/password sign in and sign up
- `/dashboard`: user projects, project summaries, global task breakdown
- `/projects/new`: project creation form
- `/projects/[id]`: project board, charts, version filter, task CRUD, team management, project settings, versions, custom statuses

## Roles

- `viewer`: read-only access
- `member`: add, edit, and delete tasks
- `admin`: manage tasks, members, versions, and project metadata
- `owner`: admin rights plus project deletion

## Conventions

- Supabase browser client lives in `lib/supabase.ts`.
- Shared domain types live in `lib/types.ts`.
- Shared role/status helpers live in `lib/utils.ts`.
- App shell, sidebar, top bar, and logo live in `components/`.
- Route-level UI lives under `app/`.
- RLS and RPC definitions live in `supabase/schema.sql`.
- Demo data lives in `supabase/seed.sql`.
- Project statuses are customizable per project in `project_statuses`; tasks store the selected status key in `tasks.status`.

For future additions, read this file first, then inspect only the route/component/helper directly related to the change.

## Environment Variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
