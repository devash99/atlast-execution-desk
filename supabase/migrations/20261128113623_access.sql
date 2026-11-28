-- Access rules. The browser and server actions use the signed-in user's token.
-- Signed-in staff can READ records. Nobody can write a table directly:
-- every change goes through a function that checks the caller.

-- Who is calling? Returns nothing for unlinked or inactive accounts.
create function app.current_person_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.people
  where auth_user_id = auth.uid() and is_active and app_role is not null
$$;

create function app.current_role_name() returns text
language sql stable security definer set search_path = '' as $$
  select app_role from public.people
  where auth_user_id = auth.uid() and is_active
$$;

create function app.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.current_role_name() in ('admin','coordinator'), false)
$$;

-- History is written by the database, not by app users.
create function app.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(old) - 'updated_at') = (to_jsonb(new) - 'updated_at') then
    return new;
  end if;
  insert into public.activity_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
  values (app.current_person_id(), tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end, lower(tg_op),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- Participant rows are the one thing that is removed, when a meeting is edited.
create trigger meeting_participants_history after insert or delete on public.meeting_participants
  for each row execute function app.log_change();

do $$
declare t text;
begin
  foreach t in array array['people','meetings','extracted_items','decisions','tasks',
    'task_dependencies','follow_ups','reminders'] loop
    execute format('create trigger %I_history after insert or update on public.%I
      for each row execute function app.log_change()', t, t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['people','meetings','meeting_participants','extraction_runs',
    'extracted_items','decisions','tasks','task_dependencies','follow_ups','activity_logs',
    'reminders','automation_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy staff_read on public.%I for select to authenticated
      using ((select app.is_staff()))', t);
  end loop;
end $$;

-- Everyone linked can read their own profile.
create policy own_profile on public.people for select to authenticated
  using (auth_user_id = (select auth.uid()) and is_active);

-- Create or edit a meeting and its participants in one transaction.
create function public.save_meeting(
  p_title text, p_meeting_date date, p_category text, p_raw_notes text,
  p_participant_ids uuid[], p_discussion_points text default null,
  p_follow_up_requirements text default null, p_meeting_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_person uuid := app.current_person_id(); v_id uuid;
begin
  if v_person is null or not app.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_participant_ids), 0) = 0 then
    raise exception 'Add at least one participant' using errcode = '23514';
  end if;

  if p_meeting_id is null then
    insert into public.meetings (title, meeting_date, category, raw_notes,
      discussion_points, follow_up_requirements, created_by)
    values (btrim(p_title), p_meeting_date, p_category, p_raw_notes,
      p_discussion_points, p_follow_up_requirements, v_person)
    returning id into v_id;
  else
    update public.meetings set title = btrim(p_title), meeting_date = p_meeting_date,
      category = p_category, raw_notes = p_raw_notes,
      discussion_points = p_discussion_points,
      follow_up_requirements = p_follow_up_requirements
    where id = p_meeting_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Meeting not found' using errcode = 'P0002';
    end if;
    delete from public.meeting_participants
    where meeting_id = v_id and person_id <> all (p_participant_ids);
  end if;

  insert into public.meeting_participants (meeting_id, person_id)
  select v_id, x from (select distinct unnest(p_participant_ids) as x) s
  on conflict (meeting_id, person_id) do nothing;
  return v_id;
end $$;

-- A member's only view of work: their own tasks, with the approved source
-- sentence and the names needed for that task. Never the full notes.
create function public.my_tasks()
returns table (
  id uuid, title text, description text, status text, due_date date,
  deadline_text text, priority text, blocked_reason text,
  founder_attention boolean, attention_type text, attention_reason text,
  attention_response text, completion_note text,
  meeting_title text, meeting_date date, source_evidence text,
  approved_by_name text, waiting_on jsonb
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.description, t.status, t.due_date, t.deadline_text,
    t.priority, t.blocked_reason, t.founder_attention, t.attention_type,
    t.attention_reason, t.attention_response, t.completion_note,
    m.title, m.meeting_date,
    case when i.review_status = 'approved' and i.evidence_verified then i.source_evidence end,
    a.full_name,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'label', coalesce(d.external_description, p.title),
        'owner', o.full_name,
        'done', d.resolved_at is not null or coalesce(p.status = 'completed', false))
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

revoke all on schema app from public, anon;
grant usage on schema app to authenticated;
revoke all on all functions in schema app from public, anon, authenticated;
grant execute on function app.current_person_id(), app.current_role_name(), app.is_staff()
  to authenticated;
revoke all on function public.save_meeting(text,date,text,text,uuid[],text,text,uuid),
  public.my_tasks() from public, anon;
grant execute on function public.save_meeting(text,date,text,text,uuid[],text,text,uuid),
  public.my_tasks() to authenticated;
