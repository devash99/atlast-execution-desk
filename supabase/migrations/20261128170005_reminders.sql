-- Daily reminder queue. It builds draft reminders that a person copies and handles.
-- Nothing is ever sent from the database or the app.

-- The reminders that should be open on a given day. Everything else is out of date.
create function app.wanted_reminders(p_today date)
returns table (task_id uuid, follow_up_id uuid, kind text, target_due_date date, recipient_id uuid, draft_message text)
language sql stable security definer set search_path = '' as $$
  -- unfinished tasks that are overdue or due within three days
  select t.id, null::uuid,
    case when t.due_date < p_today then 'overdue' else 'due_soon' end,
    t.due_date,
    case when o.kind = 'internal' and o.is_active then o.id end,
    case
      when o.kind = 'internal' and o.is_active then o.full_name || ', a reminder: '
      when o.kind = 'external' then 'For our team to check with ' || o.full_name || coalesce(' (' || o.affiliation || ')', '') || ': '
      else 'Someone on our team needs to take this: '
    end
    || '"' || rtrim(t.title, '.') || '"'
    || case when t.due_date < p_today
         then ' was due on ' || to_char(t.due_date, 'FMDD Mon YYYY') || ' and isn''t marked as completed.'
         else ' is due on ' || to_char(t.due_date, 'FMDD Mon YYYY') || '.' end
    || case when o.kind = 'internal' and o.is_active then ' Please update its status in Execution Desk.' else '' end
  from public.tasks t
  left join public.people o on o.id = t.owner_id
  where t.status in ('pending','in_progress','blocked')
    and t.due_date <= p_today + 3
    -- a linked follow-up on the same date is the one reminder for that work
    and not exists (
      select 1 from public.follow_ups f
      where f.task_id = t.id and f.status = 'open' and f.due_date = t.due_date)
  union all
  -- open follow-ups on the same dates. The message is for the team member, not the outside contact.
  select null, f.id,
    case when f.due_date < p_today then 'overdue' else 'due_soon' end,
    f.due_date,
    case when c.kind = 'internal' and c.is_active then c.id end,
    case when c.kind = 'internal' and c.is_active then c.full_name || ', a follow-up'
         else 'Nobody is assigned to this follow-up' end
    || coalesce(' with ' || s.full_name || coalesce(' (' || s.affiliation || ')', ''), '')
    || case when f.due_date < p_today
         then ' was due on ' || to_char(f.due_date, 'FMDD Mon YYYY') || ' and is still open: '
         else ' is due on ' || to_char(f.due_date, 'FMDD Mon YYYY') || ': ' end
    || f.description
  from public.follow_ups f
  left join public.people s on s.id = f.stakeholder_id
  left join public.people c on c.id = f.assigned_to
  where f.status = 'open' and f.due_date <= p_today + 3
$$;

-- One run: retire, bring back, refresh and add, then record what happened. If any step
-- fails, all reminder changes are undone and only the failed run is recorded.
create function app.run_reminders(p_source text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (pg_catalog.now() at time zone 'Asia/Kolkata')::date;
  v_started timestamptz := pg_catalog.clock_timestamp();
  v_retired integer; v_restored integer; v_created integer; v_open integer;
  v_summary jsonb;
begin
  -- two runs at once would otherwise both try to add the same reminders
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('app.run_reminders'));
  begin
    update public.reminders r set status = 'obsolete'
    where r.status = 'open' and not exists (
      select 1 from app.wanted_reminders(v_today) w
      where w.kind = r.kind and w.target_due_date = r.target_due_date
        and w.task_id is not distinct from r.task_id and w.follow_up_id is not distinct from r.follow_up_id);
    get diagnostics v_retired = row_count;

    -- retired earlier but needed again, for example after a task is reopened
    update public.reminders r set status = 'open', recipient_id = w.recipient_id, draft_message = w.draft_message
    from app.wanted_reminders(v_today) w
    where r.status = 'obsolete' and w.kind = r.kind and w.target_due_date = r.target_due_date
      and w.task_id is not distinct from r.task_id and w.follow_up_id is not distinct from r.follow_up_id;
    get diagnostics v_restored = row_count;

    -- the owner or wording may have changed since the draft was written
    update public.reminders r set recipient_id = w.recipient_id, draft_message = w.draft_message
    from app.wanted_reminders(v_today) w
    where r.status = 'open' and w.kind = r.kind and w.target_due_date = r.target_due_date
      and w.task_id is not distinct from r.task_id and w.follow_up_id is not distinct from r.follow_up_id
      and (r.recipient_id is distinct from w.recipient_id or r.draft_message <> w.draft_message);

    -- handled reminders still exist, so they are never created again
    insert into public.reminders (task_id, follow_up_id, kind, target_due_date, recipient_id, draft_message)
    select w.task_id, w.follow_up_id, w.kind, w.target_due_date, w.recipient_id, w.draft_message
    from app.wanted_reminders(v_today) w
    where not exists (
      select 1 from public.reminders r
      where r.kind = w.kind and r.target_due_date = w.target_due_date
        and r.task_id is not distinct from w.task_id and r.follow_up_id is not distinct from w.follow_up_id);
    get diagnostics v_created = row_count;

    select count(*) into v_open from public.reminders where status = 'open';
    v_summary := jsonb_build_object('source', p_source, 'created', v_created, 'restored', v_restored,
      'retired', v_retired, 'open', v_open);
    insert into public.automation_runs (job_name, run_date, status, summary, started_at, completed_at)
    values ('daily_reminders', v_today, 'succeeded', v_summary, v_started, pg_catalog.clock_timestamp());
  exception when others then
    v_summary := jsonb_build_object('source', p_source, 'failed', true);
    insert into public.automation_runs (job_name, run_date, status, summary, error_message, started_at, completed_at)
    values ('daily_reminders', v_today, 'failed', v_summary, left(sqlerrm, 500), v_started, pg_catalog.clock_timestamp());
  end;
  return v_summary;
end $$;

create function public.run_reminders_now() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_staff();
  return app.run_reminders('manual');
end $$;

-- Handled means a person dealt with the reminder. It never changes the task or follow-up.
create function public.set_reminder_status(p_reminder_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_person uuid := app.require_staff(); v_old text;
begin
  if p_status is null or p_status not in ('open','handled') then
    perform app.refuse('Choose a status from the list.');
  end if;
  select status into v_old from public.reminders where id = p_reminder_id for update;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  if v_old = p_status then return; end if;
  if v_old not in ('open','handled') then
    perform app.refuse('This reminder is out of date. Refresh the page.');
  end if;
  update public.reminders set status = p_status,
    handled_by = case when p_status = 'handled' then v_person end,
    handled_at = case when p_status = 'handled' then pg_catalog.now() end
  where id = p_reminder_id;
end $$;

revoke all on function app.wanted_reminders(date), app.run_reminders(text) from public, anon, authenticated;
revoke all on function public.run_reminders_now(), public.set_reminder_status(uuid, text) from public, anon, authenticated;
grant execute on function public.run_reminders_now(), public.set_reminder_status(uuid, text) to authenticated;
