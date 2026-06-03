# FlowTrack

FlowTrack is a Next.js 14 project tracking app with Supabase Auth, project roles, Kanban task flow, version filtering, and Recharts reporting.

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Create a Supabase project and run:

```text
supabase/schema.sql
```

3. Copy env vars:

```bash
cp .env.example .env.local
```

4. Fill:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

5. Start the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Demo Data

Create at least two Supabase Auth users first, then run:

```text
supabase/seed.sql
```

The first auth user becomes project owner. The second becomes a member.

## Deploy To Vercel

1. Push the repo to GitHub.
2. Create a Vercel project from the repo.
3. Add the three Supabase env vars in Vercel Project Settings.
4. Deploy.
5. In Supabase Auth settings, add the Vercel URL to allowed redirect/site URLs.

## Files

- `PROJECT.md`: compact project map for future AI/code additions
- `supabase/schema.sql`: tables, RLS policies, triggers, RPC helpers
- `supabase/seed.sql`: demo project seed
- `app/`: Next.js App Router pages
- `components/`: reusable UI and brand shell
