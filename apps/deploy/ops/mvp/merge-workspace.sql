-- Moves every Deploy row of workspace :'old_id' to the Soroi workspace :'new_id', then removes the old row.
-- Run with Deploy stopped: psql "$POSTGRES_URL" -v old_id=… -v new_id=… -v new_name=… -f merge-workspace.sql
-- Every workspace_id column is rewritten. The old row goes only when nothing points at it any more,
-- because most foreign keys cascade on delete.
\set ON_ERROR_STOP on
begin;

select set_config('merge.old_id', :'old_id', true), set_config('merge.new_id', :'new_id', true),
  set_config('merge.new_name', :'new_name', true);

do $$
declare
  old_id uuid := current_setting('merge.old_id')::uuid;
  new_id uuid := current_setting('merge.new_id')::uuid;
  col record;
  moved bigint;
  left_over bigint;
begin
  if not exists (select 1 from workspace where id = old_id) then
    raise exception 'workspace % does not exist', old_id;
  end if;
  if exists (select 1 from workspace where id = new_id) then
    raise exception 'workspace % already exists in Deploy', new_id;
  end if;

  insert into workspace
  select (jsonb_populate_record(null::workspace,
    to_jsonb(w) || jsonb_build_object('id', new_id, 'name', current_setting('merge.new_name')))).*
  from workspace w where w.id = old_id;

  for col in
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'workspace_id' and table_name <> 'workspace'
    order by table_name
  loop
    execute format('update %I set workspace_id = $1 where workspace_id = $2', col.table_name)
      using new_id, old_id;
    get diagnostics moved = row_count;
    if moved > 0 then raise notice '% rows in %', moved, col.table_name; end if;
  end loop;

  for col in
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'workspace_id' and table_name <> 'workspace'
  loop
    execute format('select count(*) from %I where workspace_id = $1', col.table_name)
      into left_over using old_id;
    if left_over > 0 then
      raise exception '% rows in % still point at the old workspace', left_over, col.table_name;
    end if;
  end loop;

  delete from workspace where id = old_id;
  raise notice 'workspace % is now %', old_id, new_id;
end $$;

commit;
