-- The database roles of the apps that read Soroi Account's database.
-- Run it as a superuser in that database, after Account's first release made the "auth" schema.
-- Run it again after a new app joins. Give passwords only for roles that are new or get a new one.
--
--   psql -d <database> -v notes_password=… -v git_password=… -f ops/launch/roles.sql
\set ON_ERROR_STOP on
begin;

-- These apps keep their tables in this database, each in its own schema.
create temp table tenant (role text primary key);
insert into tenant values ('soroi_notes'), ('soroi_issues'), ('soroi_translate'), ('soroi_design'), ('soroi_secrets'), ('soroi_posts'), ('soroi_calendar'), ('soroi_docs'), ('soroi_sheets'), ('soroi_photos'), ('soroi_time');
-- These apps have their own database and only read who is signed in.
-- Deploy runs outside Docker on the same server and reads this database through 127.0.0.1:15432.
create temp table reader (role text primary key);
insert into reader values ('soroi_analytics'), ('soroi_errors'), ('soroi_git'), ('soroi_deploy');

select format('create role %I login', role) from (table tenant union table reader) r
where not exists (select from pg_roles where rolname = role) \gexec
select format('alter role %I nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls', role)
from (table tenant union table reader) r \gexec

\if :{?notes_password}
alter role soroi_notes password :'notes_password';
\endif
\if :{?issues_password}
alter role soroi_issues password :'issues_password';
\endif
\if :{?translate_password}
alter role soroi_translate password :'translate_password';
\endif
\if :{?design_password}
alter role soroi_design password :'design_password';
\endif
\if :{?secrets_password}
alter role soroi_secrets password :'secrets_password';
\endif
\if :{?posts_password}
alter role soroi_posts password :'posts_password';
\endif
\if :{?calendar_password}
alter role soroi_calendar password :'calendar_password';
\endif
\if :{?docs_password}
alter role soroi_docs password :'docs_password';
\endif
\if :{?sheets_password}
alter role soroi_sheets password :'sheets_password';
\endif
\if :{?photos_password}
alter role soroi_photos password :'photos_password';
\endif
\if :{?time_password}
alter role soroi_time password :'time_password';
\endif
\if :{?analytics_password}
alter role soroi_analytics password :'analytics_password';
\endif
\if :{?errors_password}
alter role soroi_errors password :'errors_password';
\endif
\if :{?git_password}
alter role soroi_git password :'git_password';
\endif
\if :{?deploy_password}
alter role soroi_deploy password :'deploy_password';
\endif

-- Each tenant creates and owns its own schema. Migration journals share the "drizzle" schema.
create schema if not exists drizzle;
select format('grant connect, create on database %I to %I', current_database(), role) from tenant \gexec
select format('grant usage, create on schema drizzle to %I', role) from tenant \gexec
select format('grant connect on database %I to %I', current_database(), role) from reader \gexec

-- What an app needs to know who is signed in: no password hashes, no second factors, no e-mail links.
select format('grant usage on schema auth to %I', role) from (table tenant union table reader) r \gexec
select format('grant select (id, email, email_verified_at, name, image, has_password, created_at) on auth.users to %I', role)
from (table tenant union table reader) r \gexec
select format('grant select on auth.workspaces, auth.members to %I', role) from (table tenant union table reader) r \gexec

-- Apps read and renew sessions, switch the workspace and sign out. They cannot make a session.
select format('grant select, delete on auth.sessions to %I', role) from (table tenant union table reader) r \gexec
select format('grant update (expires_at, last_seen_at, workspace_id) on auth.sessions to %I', role)
from (table tenant union table reader) r \gexec

-- Sheets and Time make API tokens for their desktop apps and the Time Chrome extension, and read them on each call.
-- Each app's token prefix keeps its tokens out of the other apps.
select format('grant select, insert, delete on auth.api_tokens to %I', role) from unnest(array['soroi_sheets', 'soroi_time']) role \gexec
select format('grant update (last_used_at) on auth.api_tokens to %I', role) from unnest(array['soroi_sheets', 'soroi_time']) role \gexec
select format('grant select, insert, update, delete on auth.rate_limits to %I', role) from unnest(array['soroi_sheets', 'soroi_time']) role \gexec

-- Deleting a workspace deletes its secrets.
grant references (id) on auth.workspaces to soroi_secrets;

-- Calendar shows Notes pages that have a date, and changes their date and task state.
-- It reads and writes only these columns. Notes makes the table, so run this again after Notes' release.
select 'grant usage on schema notes to soroi_calendar' where to_regclass('notes.page') is not null \gexec
select 'grant select (id, workspace_id, title, plan) on notes.page to soroi_calendar' as statement
where exists (select from information_schema.columns where table_schema = 'notes' and table_name = 'page' and column_name = 'plan')
union all
select 'grant update (plan, updated_at, updated_by) on notes.page to soroi_calendar'
where exists (select from information_schema.columns where table_schema = 'notes' and table_name = 'page' and column_name = 'plan') \gexec

commit;
