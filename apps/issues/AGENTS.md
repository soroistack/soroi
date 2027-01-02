# AGENTS.md

Rules for AI coding agents in this repository. Read the code to learn how things work. This file holds only decisions and rules that the code does not show.

## Before you finish a task

1. Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.
2. Add or update tests for every pure function and rule you change.

Never run `pnpm build` during normal work. Ask before every commit.

## Product

- Soroi Issues is a simple Linear alternative for small teams, part of the Soroi suite. It started as Kanbanana (desktop app, then web app); that repo, its AUR and Homebrew packages are closed. Browser only: do not bring back a desktop client, CLI or packaging without a product decision.
- Simple on purpose. Workspaces, teams with keys (`WEB-12`), workflow states, priorities, assignees, labels, comments. No cycles, projects, roadmaps, custom fields or integrations without a product decision.
- Git is the one integration (`features/git`). Each workspace has one signed webhook (`/api/git/<workspaceId>`) for GitHub and Soroi Git push events. A commit links to an issue when its subject names the issue id (`feat: add totals (WEB-12)`); there is no AI matching. The issue shows the commits and the branches they are on. Git never changes an issue's status (owner decision 2026-12-15).
- Feedback (`features/feedback`, KAA-162): bug reports and ideas of the people who use an app. `POST /api/sdk/feedback` (`Feedback.send` of `@soroi/sdk`, the "Send feedback" dialog of `@soroi/ui`) takes a project key with Errors or Issues, also the public one. So it is an open endpoint: 5 a minute and 20 an hour per address, 100 an hour per project, 64 KB, and answers that say nothing about the workspace. Each one makes an issue in the first `triage` status (added with the first feedback; its column shows only while it has cards), in the team set for the project in Settings (default: the first team). Crashes stay in Soroi Monitor, questions go to Soroi Support.
- Feedback text comes from strangers. Keep it in `issue_feedback`, show it as plain text, never as Markdown, and mark it as data for agents in MCP answers.
- Soroi Account signs people in, creates workspaces and handles people, invites and roles. Issues reads the shared `soroi` session cookie through `@soroi/auth`. Do not add sign-in pages, invites or workspace creation here.
- A workspace is a Soroi workspace. The first request of a workspace adds its default team, states and labels (`ensureWorkspaceSetup`). Admins and owners manage teams, statuses and labels; members do everything else.
- The header, workspace switcher, apps menu and avatar menu come from `@soroi/ui` (`AppHeader`).
- English only. Write strings in the JSX. Sentence case, no em dashes.

## Code structure

Same as Glance, Dokkr and PlainGit:

```
src/
  routes/          thin route files: path, loader, compose feature components
  features/<name>/
    components/    UI, one component per .tsx file
    server/        router.ts (tRPC), service.ts, schema.ts (Drizzle)
    <name>.ts      shared constants, zod schemas, pure functions
    *.test.ts      tests next to the code
  ui/              design system primitives
  platform/        env, db, tRPC wiring, root router, schema list
```

- No `lib/`, `utils`, `helpers`, `common` or `misc`. Name each file for the one thing it holds.
- `features/*/server/**` is server-only. Lint stops UI code from importing it; `import type` is allowed.
- Plain functions and objects. No classes, no decorators (lint enforces it).
- `useEffect` and `useQuery` need a `// effect:` or `// client-query:` reason comment (lint enforces it). Page data comes from route loaders with `ensureQueryData` and `useSuspenseQuery`.
- Read env only through `~/platform/env`.
- Call `@soroi/auth` only on the server. Changes must run in POST requests (tRPC mutations, `createServerFn({ method: "POST" })`).

## Data

- Postgres, Drizzle with `casing: "snake_case"`. Every schema change ships with a migration from `pnpm db:generate`. Never `drizzle-kit push`.
- Tables and enums live in the Postgres schema `issues` of the shared `soroi` database. Migrations go to `drizzle.__issues_migrations` (`pnpm db:migrate`, `pnpm db:generate`).
- Soroi Account owns the `auth` schema. App tables store `workspace_id` and user ids without foreign keys into it.
- Every board query and change runs through `workspaceProcedure`, scoped to the session's active workspace. A row of another workspace answers NOT_FOUND.
- Issue numbers come from `team.next_number`, taken and bumped in one UPDATE. Numbers are never reused.
- Cards sort by `sort_order` (float). A drop takes the middle between its neighbours (`sortOrderBetween`).
- Done and canceled issues leave the board 14 days after they close. Canceled issues never show as a column.
- Activity: status, priority, assignee, label and title changes are rows in `issue_event`, written in the same transaction as the change. Description edits are not recorded (autosave would flood it). The same person changing the same field within a minute edits their last event instead (`eventWrite`). "Created" comes from the issue row itself.
- Files of descriptions and comments are rows in `file` (Postgres `bytea`, any type, 10 MB). The text holds an image as `![](/files/<id>)` and any other file as a link, `[plan.pdf](/files/<id>/plan.pdf)`. The name lives only in the text and the URL. `/files/` checks on every read that the person is a member of the file's workspace. Only the types in `IMAGE_TYPES` (no SVG) open in the browser, the rest always download. Deleting an issue keeps its files.
- A file can come from the person's computer or from Soroi Files. `/api/from-files` lists Soroi Files as the person and stores a copy, with the same limits (KAA-100). An upload never goes to Soroi Files.
- Imports (`features/import`, page `/import`, owners and admins): the browser reads a Linear or Jira CSV and shows a preview; the server gets batches of 100. `issue.import_source` and `issue.import_id` hold the id there (for Jira with the project key), so a second import updates. An issue changed here after its import (`updated_at` > `imported_at`) is never overwritten. File import only, no API connections (KAA-134).
- Live updates: every successful tRPC mutation and MCP write calls `publishChange`, and `/api/live` (server-sent events) tells the workspace's open boards to reload. The bus is in-process (`live-bus.ts`); more than one server process needs Postgres LISTEN/NOTIFY first. A 60-second poll is the fallback.

## Dev

- `pnpm dev` serves http://issues.soroi.localhost:3017. Needs Node 24.7+ (`.nvmrc`), the suite Postgres and Soroi Account on :3075 for sign-in.
- `pnpm db:seed` fills the Acme workspace of the account seed with two teams and sample issues. Run `pnpm seed` in `apps/account` first.
- Tests use `.env.test` and the database `soroi_issues_test` (`pnpm db:migrate:test`).
