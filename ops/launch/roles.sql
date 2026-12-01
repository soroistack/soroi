-- The database roles of the apps that share Soroi Account's database.
-- Run it as a superuser in that database, after Account's first release made the "auth" schema.
-- Run it again after a new app joins. It changes nothing that is already right.
--
--   psql -d <database> -v notes_password=… -v issues_password=… -f ops/launch/roles.sql
\set ON_ERROR_STOP on
begin;

select 'create role soroi_notes login' where not exists (select from pg_roles where rolname = 'soroi_notes') \gexec
select 'create role soroi_issues login' where not exists (select from pg_roles where rolname = 'soroi_issues') \gexec
alter role soroi_notes password :'notes_password' nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;
alter role soroi_issues password :'issues_password' nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;

-- Each app creates and owns its own schema. Migration journals share the "drizzle" schema.
select format('grant connect, create on database %I to soroi_notes, soroi_issues', current_database()) \gexec
create schema if not exists drizzle;
grant usage, create on schema drizzle to soroi_notes, soroi_issues;

-- What an app needs to know who is signed in: no password hashes, no second factors, no e-mail links.
grant usage on schema auth to soroi_notes, soroi_issues;
grant select (id, email, email_verified_at, name, image, has_password, created_at) on auth.users to soroi_notes, soroi_issues;
grant select on auth.workspaces, auth.members to soroi_notes, soroi_issues;

-- Apps read and renew sessions, switch the workspace and sign out. They cannot make a session.
grant select, delete on auth.sessions to soroi_notes, soroi_issues;
grant update (expires_at, last_seen_at, workspace_id) on auth.sessions to soroi_notes, soroi_issues;

commit;
