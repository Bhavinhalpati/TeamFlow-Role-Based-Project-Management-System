# TeamFlow

TeamFlow is a role-based project and task management app built with React, TypeScript, Vite, Tailwind CSS, and Supabase. Authentication, PostgreSQL, Row Level Security, and private task attachments are provided by Supabase.

## Project layout

- `frontend/` contains the React/Vite application, its dependencies, and frontend environment files.
- `backend/supabase/` contains PostgreSQL migrations and Supabase Edge Functions. Supabase hosts the database, Auth, and Storage; there is no separate Express server.

## Requirements

- Node.js 20.19+ or 22.12+
- A Supabase project
- Supabase CLI (for deploying the invitation and AI Edge Functions)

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

3. Apply all migrations in order in the Supabase SQL Editor (the files are under `backend/supabase/migrations/`):

   - `20261208000000_teamflow_schema.sql`
   - `20261208010000_custom_roles_and_claims.sql`
   - `20261208020000_productivity_modules.sql`
   - `20261208030000_ai_assistant.sql`
   - `20261208040000_team_chat.sql`
   - `20261209010000_manage_builtin_role_permissions.sql`
   - `20261209020000_delete_project_chat.sql`

   To use the Supabase CLI, initialize and link it from `backend/` if needed, then run `supabase db push` there.

   They create the schema, signup profile trigger, RLS policies, private attachment buckets, custom roles, role-task claiming, per-user notifications, task mentions, workload RPC, AI conversation history, and private real-time team chat. Apply every migration in order; the AI and chat features require their corresponding migrations.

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

6. To enable the AI Project Assistant, deploy its Edge Function and set provider credentials as server-side Supabase secrets:

   ```powershell
   Push-Location .\backend
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase functions deploy ai-project-assistant
   supabase secrets set AI_API_KEY="your-provider-key" AI_MODEL="your-model"
   # Optional: use another OpenAI-compatible HTTPS chat-completions endpoint
   supabase secrets set AI_API_URL="https://your-provider.example/v1/chat/completions"
   Pop-Location
   ```

   `AI_API_KEY`, `AI_MODEL`, and the optional `AI_API_URL` are read only by the Edge Function; never add them to frontend environment variables. The assistant sends the user's authorized project/task context and conversation to the configured provider, is read-only, and is rate-limited to six requests per minute per user. Review the provider's privacy and data-retention terms before enabling it.

   If the app reports **“Failed to send a request to the Edge Function,”** the browser did not receive a response from the function. Confirm the deployment succeeded in the same Supabase project whose Project URL and anon key are in `frontend/.env.local`, make sure migration `20261208030000_ai_assistant.sql` has been applied, and inspect **Supabase Dashboard → Edge Functions → ai-project-assistant → Logs**. Provider errors are different: HTTP `401`/`403` means `AI_API_KEY` was rejected or lacks access; `404` means `AI_API_URL` or `AI_MODEL` was not found; and `429` means the provider rate limit or usage quota was reached. For OpenAI, leave `AI_API_URL` unset to use `https://api.openai.com/v1/chat/completions`, set `AI_MODEL` to a model available to the key, and check the OpenAI API billing and usage limits.

   Team Chat uses membership-scoped RLS, private Realtime channels, and a private `chat-attachments` bucket. Direct messages are limited to teammates who share a project; project groups can be created and managed by users with project task-management access.

7. Start the frontend:

   ```sh
   npm run dev
   ```

## Available scripts

Run these commands from the project root; they forward to `frontend/`:

- `npm run dev` — start the Vite development server
- `npm run build` — type-check and create a production build
- `npm run lint` — run Oxlint
- `npm test` — run permission and AI-context-scope unit tests
- `npm run preview` — preview the production build

## Access model

- **Admin:** manage projects, project teams, tasks, member roles, and invitations.
- **Manager:** access projects assigned to them, manage their project tasks, assign project developers, and review team work.
- **Developer:** access projects they belong to, see tasks assigned to them, change their own task status, comment, and upload task files.
- **Custom roles:** admins create roles under **Roles & permissions**, choose a responsibility description and task permissions, then assign those roles to team members. Role-assigned tasks appear to matching project members; one member claims a task before changing its status.
- **Calendar:** view RLS-authorized task due dates and project deadlines; the Tasks board supports permission-gated drag-and-drop status changes.
- **Notifications:** receive in-app real-time assignment, comment, mention, and deadline alerts. Deadline reminders are generated while the app is open (on load and every 30 minutes), not while a user is offline.
- **Team workload:** admins, managers, and custom roles with task-management and team-view permissions can view aggregated task statistics for their manageable project teams.
- **AI Project Assistant:** get read-only answers, work-planning ideas, risk summaries, and progress reports based on data your account can already access. Configure a compatible AI provider in Edge Function secrets before using it.
- **Team Chat:** send persistent direct and project-group messages, reply, react, mention teammates, upload private attachments, and see live presence/typing and unread counts. Private conversations are not automatically visible to administrators; admins must be conversation members.

RLS policies protect every application table and the private Storage bucket. Security-definer helper functions use a fixed `search_path` to avoid recursive membership policies. Custom-role permissions are enforced in the database; custom roles cannot administer users, assign roles, or grant administrator access.

## Notes

- Enable email confirmation and configure the Auth redirect URLs in the Supabase dashboard for the deployment environment.
- If auth shows “cannot reach your Supabase project,” copy the exact **Project URL** from Supabase **Settings → API** into `frontend/.env.local`, confirm the project is active, and restart Vite. Do not use the Supabase dashboard URL.
- Password reset links return to `/reset-password`; add that URL to Supabase Auth's allowed redirect URLs.
- Task attachment access is private and served using short-lived signed URLs. The storage bucket enforces a 10 MB limit.
- Project and task data is fetched live from Supabase; the application does not include demo records.
