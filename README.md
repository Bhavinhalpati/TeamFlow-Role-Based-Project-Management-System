# TeamFlow

TeamFlow is a role-based project and task management app built with React, TypeScript, Vite, Tailwind CSS, and Supabase. Authentication, PostgreSQL, Row Level Security, and private task attachments are provided by Supabase.

## Project layout

- `frontend/` contains the React/Vite application, its dependencies, and frontend environment files.
- `backend/supabase/` contains PostgreSQL migrations and Supabase Edge Functions. Supabase hosts the database, Auth, and Storage; there is no separate Express server.

## Requirements

- Node.js 20.19+ or 22.12+
- A Supabase project
- Supabase CLI (for deploying the invitation Edge Function)

## Local setup

1. Install dependencies:

   ```sh
   npm --prefix frontend install
   ```

2. In `frontend/`, copy `.env.example` to `.env.local` and set the Supabase project URL and publishable anon key:

   ```powershell
   Copy-Item .\frontend\.env.example .\frontend\.env.local
   ```

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

   The frontend uses only the public anon key. Never put a Supabase service-role key in a `VITE_` variable or browser code.

3. Apply both migrations in order in the Supabase SQL Editor (the files are under `backend/supabase/migrations/`):

   - `20261208000000_teamflow_schema.sql`
   - `20261208010000_custom_roles_and_claims.sql`

   To use the Supabase CLI, initialize and link it from `backend/` if needed, then run `supabase db push` there.

   They create the schema, signup profile trigger, RLS policies, private attachment bucket, custom roles, and role-task claiming.

4. Register your first account at `/register`. In the Supabase SQL Editor, promote that account to the initial administrator:

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'you@yourcompany.com';
   ```

   Subsequent role changes are available only to admins in TeamFlow. Reassign projects before demoting a manager who still owns projects.

5. To enable admin email invitations, link the Supabase project and deploy the Edge Function:

   ```powershell
   Push-Location .\backend
   supabase functions deploy invite-user
   Pop-Location
   ```

   Configure `SUPABASE_SERVICE_ROLE_KEY` as an Edge Function secret in the Supabase dashboard or with `supabase secrets set`. The service-role key is used only by the server-side function, which authenticates the caller and checks their administrator role before sending an invitation. Invited users are always created as developers.

6. Start the frontend:

   ```sh
   npm --prefix frontend run dev
   ```

## Available scripts

Run these commands from the project root:

- `npm --prefix frontend run dev` — start the Vite development server
- `npm --prefix frontend run build` — type-check and create a production build
- `npm --prefix frontend run lint` — run Oxlint
- `npm --prefix frontend run preview` — preview the production build

## Access model

- **Admin:** manage projects, project teams, tasks, member roles, and invitations.
- **Manager:** access projects assigned to them, manage their project tasks, assign project developers, and review team work.
- **Developer:** access projects they belong to, see tasks assigned to them, change their own task status, comment, and upload task files.
- **Custom roles:** admins create roles under **Roles & permissions**, choose a responsibility description and task permissions, then assign those roles to team members. Role-assigned tasks appear to matching project members; one member claims a task before changing its status.

RLS policies protect every application table and the private Storage bucket. Security-definer helper functions use a fixed `search_path` to avoid recursive membership policies. Custom-role permissions are enforced in the database; custom roles cannot administer users, assign roles, or grant administrator access.

## Notes

- Enable email confirmation and configure the Auth redirect URLs in the Supabase dashboard for the deployment environment.
- If auth shows “cannot reach your Supabase project,” copy the exact **Project URL** from Supabase **Settings → API** into `frontend/.env.local`, confirm the project is active, and restart Vite. Do not use the Supabase dashboard URL.
- Password reset links return to `/reset-password`; add that URL to Supabase Auth's allowed redirect URLs.
- Task attachment access is private and served using short-lived signed URLs. The storage bucket enforces a 10 MB limit.
- Project and task data is fetched live from Supabase; the application does not include demo records.
