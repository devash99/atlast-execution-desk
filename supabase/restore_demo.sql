-- Brings back the records saved by the last demo reset. ERASES whatever is there now.
-- To run it, change 'NO' to 'ERASE' on the v_confirm line. It is one statement:
-- if any step fails, nothing changes.
do $restore$
declare
  v_confirm text := 'NO';
  v_data jsonb;
  v_table text;
  -- parents come before the records that point to them
  v_tables text[] := array['meetings', 'meeting_participants', 'extraction_runs', 'extracted_items', 'decisions', 'tasks', 'task_dependencies', 'follow_ups', 'reminders', 'automation_runs', 'activity_logs'];
begin
  if v_confirm is distinct from 'ERASE' then
    raise exception 'Nothing was changed. To replace the current records, set v_confirm to ERASE.';
  end if;
  select data into v_data from demo_backup.snapshots order by id desc limit 1;
  if v_data is null then
    raise exception 'Nothing was changed. There is no saved copy.';
  end if;

  truncate public.reminders, public.automation_runs, public.activity_logs, public.follow_ups,
    public.task_dependencies, public.tasks, public.decisions, public.extracted_items,
    public.extraction_runs, public.meeting_participants, public.meetings;

  -- history and edit times must come back exactly as saved, so their triggers are paused
  foreach v_table in array v_tables loop
    execute format('alter table public.%I disable trigger user', v_table);
  end loop;
  foreach v_table in array v_tables loop
    execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)',
      v_table, v_table) using v_data -> v_table;
  end loop;
  foreach v_table in array v_tables loop
    execute format('alter table public.%I enable trigger user', v_table);
  end loop;
end
$restore$;
