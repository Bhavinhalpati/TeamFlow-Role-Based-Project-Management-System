# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Administrators configure workspace access, manage members and roles, and oversee projects and tasks.
- Project managers coordinate projects, assign work, and review team progress.
- Developers and custom-role members work on assigned or role-eligible tasks and collaborate with their teams.

## Product Purpose

TeamFlow helps a role-based project team plan projects, coordinate tasks, and communicate in one web workspace. Success means each person can find the work and team information relevant to their role and move it forward.

## Positioning

Workspace access is scoped by a user's role, permissions, and project membership. The database enforces those permissions with row-level security; the frontend is not the security boundary.

## Operating Context

Members use TeamFlow to manage projects and tasks, discuss work in direct or project chat, review due dates on a calendar, and check workload. Administrators also manage invitations, member roles, and custom permissions. The app is built with React, TypeScript, Vite, Tailwind CSS, and Supabase.

## Capabilities and Constraints

- Project and task views are permission-scoped. Managers coordinate projects they manage; developers see assigned and eligible role tasks.
- Team chat supports direct and project conversations, messages, replies, reactions, mentions, private attachments, live presence, and unread counts. Administrators cannot automatically read conversations unless they are members.
- Calendar and workload views use authorized project and task data.
- The AI assistant provides read-only answers and planning, risk, and report summaries using only workspace data the signed-in user may access. An administrator must configure a compatible provider through server-side Edge Function secrets.
- Authentication, database access, row-level security, and storage use Supabase. The frontend must never contain service-role or AI provider secrets.

## Brand Commitments

Keep the product name TeamFlow. The user requested a complete visual redesign while retaining existing features and workflows.

## Evidence on Hand

- Product features, roles, and access rules: `README.md` and the application routes and Supabase migrations.
- Current product name and wordmark text: `frontend/src/layouts/AppLayout.tsx`.
- No separate logo or brand asset was found in `frontend/public`; the current logo is assembled from an interface icon and text.

## Product Principles

- Show each person the work their role permits them to access.
- Make project and task progress easy to scan and act on.
- Keep collaboration attached to the projects and teams doing the work.
- Keep AI assistance read-only and grounded in authorized workspace data.
