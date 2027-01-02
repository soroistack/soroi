-- The database roles of the apps that read Soroi Account's database.
-- Run it as a superuser in that database. Soroi Deploy's share_app_database does the same per app,
-- so with Soroi Deploy this script is only for restores and soroi_deploy.
-- Give passwords only for roles that are new or get a new one.
--
--   psql -d <database> -v notes_password=… -v git_password=… -f ops/launch/roles.sql
\set ON_ERROR_STOP on
begin;

-- These apps keep their tables in this database, each in its own schema.
create temp table tenant (role text primary key);
insert into tenant values ('soroi_notes'), ('soroi_issues'), ('soroi_translate'), ('soroi_design'), ('soroi_secrets'), ('soroi_posts'), ('soroi_calendar'), ('soroi_docs'), ('soroi_files'), ('soroi_pdf'), ('soroi_sheets'), ('soroi_photos'), ('soroi_split'), ('soroi_map'), ('soroi_time'), ('soroi_chat'), ('soroi_ads'), ('soroi_support'), ('soroi_mail'), ('soroi_send'), ('soroi_newsletters'), ('soroi_apis'), ('soroi_meet'), ('soroi_monitor');
-- These apps have their own database and only read who is signed in.
-- Deploy runs outside Docker on the same server and reads this database through 127.0.0.1:15432.
create temp table reader (role text primary key);
insert into reader values ('soroi_analytics'), ('soroi_git'), ('soroi_deploy');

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
\if :{?files_password}
alter role soroi_files password :'files_password';
\endif
\if :{?pdf_password}
alter role soroi_pdf password :'pdf_password';
\endif
\if :{?sheets_password}
alter role soroi_sheets password :'sheets_password';
\endif
\if :{?photos_password}
alter role soroi_photos password :'photos_password';
\endif
\if :{?split_password}
alter role soroi_split password :'split_password';
\endif
\if :{?map_password}
alter role soroi_map password :'map_password';
\endif
\if :{?time_password}
alter role soroi_time password :'time_password';
\endif
\if :{?chat_password}
alter role soroi_chat password :'chat_password';
\endif
\if :{?ads_password}
alter role soroi_ads password :'ads_password';
\endif
\if :{?support_password}
alter role soroi_support password :'support_password';
\endif
\if :{?mail_password}
alter role soroi_mail password :'mail_password';
\endif
\if :{?send_password}
alter role soroi_send password :'send_password';
\endif
\if :{?newsletters_password}
alter role soroi_newsletters password :'newsletters_password';
\endif
\if :{?apis_password}
alter role soroi_apis password :'apis_password';
\endif
\if :{?meet_password}
alter role soroi_meet password :'meet_password';
\endif
\if :{?analytics_password}
alter role soroi_analytics password :'analytics_password';
\endif
\if :{?monitor_password}
alter role soroi_monitor password :'monitor_password';
\endif
\if :{?git_password}
alter role soroi_git password :'git_password';
\endif
\if :{?deploy_password}
alter role soroi_deploy password :'deploy_password';
\endif

-- Each tenant creates and owns its own schema. Readers only connect.
select format('grant connect, create on database %I to %I', current_database(), role) from tenant \gexec
select format('grant connect on database %I to %I', current_database(), role) from reader \gexec

-- Migration journals share the "drizzle" schema. Account owns it, like the database, so that
-- Account's release can grant it with the rest. Account's release grants all table rights
-- (apps/account/src/features/app-access/server/grants.ts), Notes' release grants Calendar's.
-- Deploy Account (and Notes) after this script.
create schema if not exists drizzle;
select format('alter schema drizzle owner to %I', pg_get_userbyid(datdba)) from pg_database
where datname = current_database() \gexec

-- Map searches places by trigrams. Only a superuser may create the extension.
create extension if not exists pg_trgm;

commit;
