-- Tracker: every change to a task, dependency, follow-up or founder request goes through
-- one of these functions. Each checks the caller, locks the row and runs as one transaction.
-- Messages raised with code RV001 are written for the user and shown as they are.

alter table public.tasks add column reopen_reason text;

-- Resolved links are history. They no longer count when looking for loops, so a link
-- added the wrong way round can be resolved and then added correctly.
create or replace function app.reject_dependency_cycle() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.depends_on_task_id is null or new.resolved_at is not null then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('app.task_dependencies'));
  if exists (
    with recursive chain(id) as (
      select new.depends_on_task_id
      union
      select d.depends_on_task_id
      from public.task_dependencies d join chain c on d.task_id = c.id
      where d.depends_on_task_id is not null and d.resolved_at is null and d.id <> new.id
    )
    select 1 from chain where id = new.task_id
  ) then
    raise exception 'This dependency would create a loop' using errcode = '23514';
  end if;
  return new;
end $$;

-- Locks one task. Staff may reach any task; a member only their own. A task a member
-- may not see gives the same answer as one that doesn't exist.
create function app.lock_task(p_task_id uuid) returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare v_person uuid := app.current_person_id(); v_task public.tasks;
begin
  if v_person is null then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into v_task from public.tasks
  where id = p_task_id and (app.is_staff() or owner_id = v_person) for update;
  if not found then raise exception 'Not allowed' using errcode = '42501'; end if;
  return v_task;
end $$;

create function app.require_open(p_task public.tasks) returns void
language plpgsql set search_path = '' as $$
begin
  if p_task.status in ('completed','cancelled') then
    raise exception 'This task is %. Reopen it before changing it.', p_task.status using errcode = 'RV001';
  end if;
end $$;

-- A link is open until a person resolves it or the task it waits for is completed.
create function app.has_open_dependency(p_task_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.task_dependencies d
    left join public.tasks p on p.id = d.depends_on_task_id
    where d.task_id = p_task_id and d.resolved_at is null and p.status is distinct from 'completed')
$$;

-- Reminders written for a date that no longer applies are retired. Null retires them all.
create function app.retire_reminders(p_task_id uuid, p_follow_up_id uuid, p_keep_date date) returns void
language sql security definer set search_path = '' as $$
  update public.reminders set status = 'obsolete'
  where status = 'open' and (task_id = p_task_id or follow_up_id = p_follow_up_id)
    and (p_keep_date is null or target_due_date <> p_keep_date)
$$;

-- Move between Pending, In Progress and Blocked, or complete.
create function public.update_task_status(
  p_task_id uuid, p_status text, p_note text default null, p_followups_reviewed boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks := app.lock_task(p_task_id);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_status is null or p_status not in ('pending','in_progress','blocked','completed') then
    perform app.refuse('Choose a status from the list.');
  end if;
  if v_task.status = p_status and (p_status <> 'blocked' or v_note is not distinct from v_task.blocked_reason) then
    return;  -- repeated click
  end if;
  perform app.require_open(v_task);
  if char_length(v_note) > 1000 then perform app.refuse('Keep the note under 1,000 characters.'); end if;
  if p_status = 'blocked' and v_note is null and not app.has_open_dependency(p_task_id) then
    perform app.refuse('Say what is blocking this task.');
  end if;
  if p_status = 'completed' then
    if app.is_staff() and not coalesce(p_followups_reviewed, false) and exists (
      select 1 from public.follow_ups where task_id = p_task_id and status = 'open') then
      perform app.refuse('This task has an open follow-up. Check it, then confirm.');
    end if;
    update public.tasks set status = 'completed', blocked_reason = null, completion_note = v_note,
      completed_by = app.current_person_id(), completed_at = now()
    where id = p_task_id;
    perform app.retire_reminders(p_task_id, null, null);
  else
    update public.tasks set status = p_status,
      blocked_reason = case when p_status = 'blocked' then v_note end
    where id = p_task_id;
  end if;
end $$;

-- Cancel, deciding what happens to each open follow-up. p_follow_ups: {"<id>": "keep" | "cancel"}
create function public.cancel_task(p_task_id uuid, p_reason text, p_follow_ups jsonb default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks; v_reason text := btrim(coalesce(p_reason, '')); v_follow record;
begin
  perform app.require_staff();
  v_task := app.lock_task(p_task_id);
  if v_task.status = 'cancelled' then return; end if;
  perform app.require_open(v_task);
  if v_reason = '' or char_length(v_reason) > 600 then
    perform app.refuse('Give a reason of up to 600 characters.');
  end if;
  for v_follow in select id from public.follow_ups where task_id = p_task_id and status = 'open' for update loop
    if coalesce(p_follow_ups->>(v_follow.id::text), '') not in ('keep','cancel') then
      perform app.refuse('Choose what happens to each open follow-up.');
    end if;
    if p_follow_ups->>(v_follow.id::text) = 'cancel' then
      update public.follow_ups set status = 'cancelled', outcome_note = 'Task cancelled: ' || v_reason
      where id = v_follow.id;
      perform app.retire_reminders(null, v_follow.id, null);
    end if;
  end loop;
  update public.tasks set status = 'cancelled', cancel_reason = v_reason, blocked_reason = null
  where id = p_task_id;
  perform app.retire_reminders(p_task_id, null, null);
end $$;

create function public.reopen_task(p_task_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks; v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform app.require_staff();
  v_task := app.lock_task(p_task_id);
  if v_task.status not in ('completed','cancelled') then return; end if;
  if v_reason = '' or char_length(v_reason) > 600 then
    perform app.refuse('Give a reason of up to 600 characters.');
  end if;
  update public.tasks set status = 'pending', reopen_reason = v_reason, cancel_reason = null,
    completion_note = null, completed_by = null, completed_at = null
  where id = p_task_id;
end $$;

-- Create a manual task (p_task_id null) or edit a task's details. The source never changes.
-- p: title, description, owner_id, due_date, priority, and expected_updated_at when editing.
create function public.save_task(p_task_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_person uuid := app.require_staff();
  v_task public.tasks;
  v_title text := btrim(coalesce(p->>'title', ''));
  v_description text := nullif(btrim(coalesce(p->>'description', '')), '');
  v_owner uuid := nullif(p->>'owner_id', '')::uuid;
  v_due date := nullif(p->>'due_date', '')::date;
  v_priority text := nullif(p->>'priority', '');
  v_id uuid;
begin
  if v_title = '' or char_length(v_title) > 500 then
    perform app.refuse('Write a title of up to 500 characters.');
  end if;
  if char_length(v_description) > 2000 then perform app.refuse('Keep the details under 2,000 characters.'); end if;
  if v_priority is not null and v_priority not in ('High','Medium','Low') then
    perform app.refuse('Choose a priority from the list.');
  end if;
  perform app.require_person(v_owner);

  if p_task_id is null then
    -- the same form sent twice returns the first task
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('app.manual_task:' || v_person::text));
    select id into v_id from public.tasks
    where extracted_item_id is null and created_by = v_person and title = v_title
      and owner_id is not distinct from v_owner and due_date is not distinct from v_due
      and created_at > now() - interval '1 minute';
    if v_id is not null then return v_id; end if;
    insert into public.tasks (title, description, owner_id, due_date, original_due_date, priority, created_by)
    values (v_title, v_description, v_owner, v_due, v_due, v_priority, v_person)
    returning id into v_id;
    return v_id;
  end if;

  v_task := app.lock_task(p_task_id);
  perform app.require_open(v_task);
  if v_task.updated_at is distinct from (p->>'expected_updated_at')::timestamptz then
    perform app.refuse('This task changed after you opened it. Refresh the page, then try again.');
  end if;
  update public.tasks set title = v_title, description = v_description, owner_id = v_owner,
    due_date = v_due, priority = v_priority
  where id = p_task_id;
  if v_due is distinct from v_task.due_date then
    perform app.retire_reminders(p_task_id, null, v_due);
  end if;
  return p_task_id;
end $$;

-- Say that a task waits for another task, or for something outside the tracker.
create function public.add_dependency(p_task_id uuid, p_depends_on uuid default null, p_external text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks; v_id uuid; v_text text := nullif(btrim(coalesce(p_external, '')), '');
begin
  perform app.require_staff();
  v_task := app.lock_task(p_task_id);
  perform app.require_open(v_task);
  if num_nonnulls(p_depends_on, v_text) <> 1 then
    perform app.refuse('Choose one task, or describe one outside dependency.');
  end if;
  if char_length(v_text) > 600 then perform app.refuse('Keep the outside dependency under 600 characters.'); end if;
  if p_depends_on = p_task_id then perform app.refuse('A task can''t wait for itself.'); end if;
  if p_depends_on is not null and not exists (
    select 1 from public.tasks where id = p_depends_on and status <> 'cancelled') then
    perform app.refuse('That task isn''t available. Refresh the page.');
  end if;

  select id into v_id from public.task_dependencies
  where task_id = p_task_id and (depends_on_task_id = p_depends_on
    or lower(btrim(external_description)) = lower(v_text));
  begin
    if v_id is null then
      insert into public.task_dependencies (task_id, depends_on_task_id, external_description)
      values (p_task_id, p_depends_on, v_text) returning id into v_id;
    else
      update public.task_dependencies set resolved_at = null, resolved_by = null where id = v_id;
    end if;
  exception when check_violation then
    perform app.refuse('That would make these tasks wait for each other.');
  end;
  return v_id;
end $$;

-- Links are never deleted. Resolving one keeps it in the history.
create function public.set_dependency_resolved(p_dependency_id uuid, p_resolved boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_person uuid := app.require_staff(); v_task_id uuid; v_task public.tasks;
begin
  select task_id into v_task_id from public.task_dependencies where id = p_dependency_id;
  if v_task_id is null then raise exception 'Not found' using errcode = 'P0002'; end if;
  v_task := app.lock_task(v_task_id);
  perform app.require_open(v_task);
  begin
    update public.task_dependencies set
      resolved_at = case when p_resolved then coalesce(resolved_at, now()) end,
      resolved_by = case when p_resolved then coalesce(resolved_by, v_person) end
    where id = p_dependency_id;
  exception when check_violation then
    perform app.refuse('That would make these tasks wait for each other.');
  end;
end $$;

-- Add (p_follow_up_id null) or edit an open follow-up with an outside contact.
create function public.save_follow_up(p_follow_up_id uuid, p_task_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks; v_old public.follow_ups; v_id uuid;
  v_stakeholder uuid := nullif(p->>'stakeholder_id', '')::uuid;
  v_chaser uuid := nullif(p->>'assigned_to', '')::uuid;
  v_due date := nullif(p->>'due_date', '')::date;
  v_description text := btrim(coalesce(p->>'description', ''));
begin
  perform app.require_staff();
  if not exists (select 1 from public.people where id = v_stakeholder and kind = 'external' and is_active) then
    perform app.refuse('Choose the outside contact for the follow-up.');
  end if;
  if v_chaser is not null and not exists (
    select 1 from public.people where id = v_chaser and kind = 'internal' and is_active) then
    perform app.refuse('Someone on the team has to follow up.');
  end if;
  if v_description = '' or char_length(v_description) > 600 then
    perform app.refuse('Describe the follow-up in up to 600 characters.');
  end if;

  if p_follow_up_id is null then
    v_task := app.lock_task(p_task_id);
    perform app.require_open(v_task);
    select id into v_id from public.follow_ups
    where task_id = p_task_id and status = 'open' and stakeholder_id = v_stakeholder
      and description = v_description;
    if v_id is not null then return v_id; end if;
    insert into public.follow_ups (meeting_id, task_id, stakeholder_id, assigned_to, description, due_date)
    values (v_task.source_meeting_id, p_task_id, v_stakeholder, v_chaser, v_description, v_due)
    returning id into v_id;
    return v_id;
  end if;

  select * into v_old from public.follow_ups where id = p_follow_up_id for update;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  if v_old.status <> 'open' then perform app.refuse('Reopen this follow-up before changing it.'); end if;
  update public.follow_ups set stakeholder_id = v_stakeholder, assigned_to = v_chaser,
    description = v_description, due_date = v_due
  where id = p_follow_up_id;
  if v_due is distinct from v_old.due_date then
    perform app.retire_reminders(null, p_follow_up_id, v_due);
  end if;
  return p_follow_up_id;
end $$;

-- Close or reopen a follow-up. This never changes its task.
create function public.set_follow_up_status(p_follow_up_id uuid, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.follow_ups; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform app.require_staff();
  if p_status is null or p_status not in ('open','done','cancelled') then
    perform app.refuse('Choose a status from the list.');
  end if;
  if char_length(v_note) > 600 then perform app.refuse('Keep the note under 600 characters.'); end if;
  select * into v_old from public.follow_ups where id = p_follow_up_id for update;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  if v_old.status = p_status then return; end if;
  if p_status <> 'open' and v_old.status <> 'open' then
    perform app.refuse('This follow-up is already closed. Refresh the page.');
  end if;
  update public.follow_ups set status = p_status,
    outcome_note = case when p_status = 'open' then null else v_note end,
    completed_at = case when p_status = 'done' then now() end
  where id = p_follow_up_id;
  if p_status <> 'open' then perform app.retire_reminders(null, p_follow_up_id, null); end if;
end $$;

create function public.request_founder_attention(p_task_id uuid, p_type text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks := app.lock_task(p_task_id); v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform app.require_open(v_task);
  if p_type is null or p_type not in ('decision','approval','action')
    or v_reason = '' or char_length(v_reason) > 600 then
    perform app.refuse('Say what the founder needs to do, in up to 600 characters.');
  end if;
  if v_task.founder_attention then
    if v_task.attention_type = p_type and v_task.attention_reason = v_reason then return; end if;
    perform app.refuse('The founder already has an open request on this task.');
  end if;
  update public.tasks set founder_attention = true, attention_type = p_type,
    attention_reason = v_reason, attention_response = null
  where id = p_task_id;
end $$;

-- Only the founder answers, and the answer is kept when the request is cleared.
create function public.respond_founder_attention(p_task_id uuid, p_response text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks; v_response text := btrim(coalesce(p_response, ''));
begin
  if app.current_person_id() is null or app.current_role_name() is distinct from 'admin' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_task := app.lock_task(p_task_id);
  if v_response = '' or char_length(v_response) > 1000 then
    perform app.refuse('Write your response in up to 1,000 characters.');
  end if;
  if not v_task.founder_attention then
    if v_task.attention_response = v_response then return; end if;
    perform app.refuse('There is no open request on this task. Refresh the page.');
  end if;
  update public.tasks set founder_attention = false, attention_response = v_response where id = p_task_id;
end $$;

-- A member's own tasks, now with closed-task details and cancelled prerequisites.
drop function public.my_tasks();
create function public.my_tasks()
returns table (
  id uuid, title text, description text, status text, due_date date,
  deadline_text text, priority text, blocked_reason text,
  founder_attention boolean, attention_type text, attention_reason text,
  attention_response text, completion_note text, completed_at timestamptz, cancel_reason text,
  meeting_title text, meeting_date date, source_evidence text,
  approved_by_name text, waiting_on jsonb
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.description, t.status, t.due_date, t.deadline_text,
    t.priority, t.blocked_reason, t.founder_attention, t.attention_type,
    t.attention_reason, t.attention_response, t.completion_note, t.completed_at, t.cancel_reason,
    m.title, m.meeting_date,
    case when i.review_status = 'approved' and i.evidence_verified then i.source_evidence end,
    a.full_name,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'label', coalesce(d.external_description, p.title),
        'owner', o.full_name,
        'done', d.resolved_at is not null or coalesce(p.status = 'completed', false),
        'cancelled', d.resolved_at is null and coalesce(p.status = 'cancelled', false))
        order by d.created_at, d.id)
      from public.task_dependencies d
      left join public.tasks p on p.id = d.depends_on_task_id
      left join public.people o on o.id = p.owner_id
      where d.task_id = t.id), '[]'::jsonb)
  from public.tasks t
  left join public.meetings m on m.id = t.source_meeting_id
  left join public.extracted_items i on i.id = t.extracted_item_id
  left join public.people a on a.id = t.approved_by
  where t.owner_id = app.current_person_id()
  order by t.due_date nulls last, t.created_at
$$;

revoke all on function app.lock_task(uuid), app.require_open(public.tasks), app.has_open_dependency(uuid),
  app.retire_reminders(uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.update_task_status(uuid, text, text, boolean),
  public.cancel_task(uuid, text, jsonb), public.reopen_task(uuid, text), public.save_task(uuid, jsonb),
  public.add_dependency(uuid, uuid, text), public.set_dependency_resolved(uuid, boolean),
  public.save_follow_up(uuid, uuid, jsonb), public.set_follow_up_status(uuid, text, text),
  public.request_founder_attention(uuid, text, text), public.respond_founder_attention(uuid, text),
  public.my_tasks() from public, anon, authenticated;
grant execute on function public.update_task_status(uuid, text, text, boolean),
  public.cancel_task(uuid, text, jsonb), public.reopen_task(uuid, text), public.save_task(uuid, jsonb),
  public.add_dependency(uuid, uuid, text), public.set_dependency_resolved(uuid, boolean),
  public.save_follow_up(uuid, uuid, jsonb), public.set_follow_up_status(uuid, text, text),
  public.request_founder_attention(uuid, text, text), public.respond_founder_attention(uuid, text),
  public.my_tasks() to authenticated;
