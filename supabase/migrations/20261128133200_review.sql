-- Review: the only way suggestions become tasks or decisions.
-- Every function checks the caller, locks the item row, and runs as one transaction.
-- Messages raised with code RV001 are written for the reviewer and shown as they are.

create function app.require_staff() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_person uuid := app.current_person_id();
begin
  if v_person is null or not app.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return v_person;
end $$;

create function app.refuse(message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', message using errcode = 'RV001';
end $$;

-- Locks one item. A second request for the same item waits here until the first finishes.
create function app.lock_item(p_item_id uuid) returns public.extracted_items
language plpgsql security definer set search_path = '' as $$
declare v_item public.extracted_items;
begin
  select * into v_item from public.extracted_items where id = p_item_id for update;
  if not found then raise exception 'Item not found' using errcode = 'P0002'; end if;
  return v_item;
end $$;

create function app.require_person(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_id is not null and not exists (select 1 from public.people where id = p_id and is_active) then
    perform app.refuse('That person isn''t available. Choose someone else.');
  end if;
end $$;

-- Writes the reviewer's values onto a pending item. The AI's original stays in ai_original.
-- A new quote is accepted only if it is exact text in the saved notes.
create function app.apply_item_edits(p_item public.extracted_items, p jsonb)
returns public.extracted_items
language plpgsql security definer set search_path = '' as $$
declare
  v_type text := p->>'item_type';
  v_description text := btrim(coalesce(p->>'description', ''));
  v_owner uuid := nullif(p->>'owner_person_id', '')::uuid;
  v_due date := nullif(p->>'due_date', '')::date;
  v_priority text := nullif(p->>'priority', '');
  v_quote text := nullif(p->>'source_evidence', '');
  v_notes text; v_pos int; v_new public.extracted_items;
begin
  if v_type is null or v_type not in ('action','decision','suggestion','open_question') then
    perform app.refuse('Choose a type.');
  end if;
  if v_description = '' or char_length(v_description) > 500 then
    perform app.refuse('Write a description of up to 500 characters.');
  end if;
  if v_priority is not null and v_priority not in ('High','Medium','Low') then
    perform app.refuse('Choose a priority from the list.');
  end if;
  -- only actions and decisions name a person; only actions have a date and priority
  if v_type not in ('action','decision') then v_owner := null; end if;
  if v_type <> 'action' then v_due := null; v_priority := null; end if;
  perform app.require_person(v_owner);

  if v_quote is not null and (v_quote is distinct from p_item.source_evidence or not p_item.evidence_verified) then
    if btrim(v_quote) = '' or char_length(v_quote) > 1500 then
      perform app.refuse('Select up to 1,500 characters from the notes.');
    end if;
    select raw_notes into v_notes from public.meetings where id = p_item.meeting_id;
    v_pos := strpos(v_notes, v_quote);
    if v_pos = 0 then
      perform app.refuse('That text isn''t in the saved notes. Select it from the notes.');
    end if;
    update public.extracted_items set source_evidence = v_quote, evidence_verified = true,
      evidence_start = v_pos - 1, evidence_end = v_pos - 1 + char_length(v_quote),
      flags = array_remove(array_remove(flags, 'quote_not_found'), 'quote_repeated')
    where id = p_item.id;
  end if;

  update public.extracted_items set item_type = v_type, description = v_description,
    owner_person_id = v_owner, due_date = v_due, priority = v_priority
  where id = p_item.id
  returning * into v_new;
  return v_new;
end $$;

-- Save corrections without approving.
create function public.save_review_item(p_item_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_item public.extracted_items;
begin
  perform app.require_staff();
  v_item := app.lock_item(p_item_id);
  if v_item.review_status not in ('pending_review','needs_clarification') then
    perform app.refuse('This item has already been reviewed. Refresh the page.');
  end if;
  perform app.apply_item_edits(v_item, p);
end $$;

-- Reject, ask for clarification, or return an item to review.
create function public.set_review_status(p_item_id uuid, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_person uuid := app.require_staff(); v_item public.extracted_items;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  v_item := app.lock_item(p_item_id);
  if v_item.review_status = p_status then return; end if;  -- repeated click
  if not ((p_status = 'rejected' and v_item.review_status in ('pending_review','needs_clarification'))
    or (p_status = 'needs_clarification' and v_item.review_status = 'pending_review')
    or (p_status = 'pending_review' and v_item.review_status in ('needs_clarification','rejected'))) then
    perform app.refuse('This item has already been reviewed. Refresh the page.');
  end if;
  if p_status = 'needs_clarification' and v_note is null then
    perform app.refuse('Write what needs to be clarified.');
  end if;
  if char_length(v_note) > 600 then perform app.refuse('Keep the note under 600 characters.'); end if;
  update public.extracted_items set review_status = p_status,
    review_note = case when p_status = 'pending_review' then review_note else v_note end,
    reviewed_by = case when p_status = 'pending_review' then null else v_person end,
    reviewed_at = case when p_status = 'pending_review' then null else now() end
  where id = p_item_id;
end $$;

-- Approve one item. An action becomes one task, a decision one decision record,
-- and a suggestion or open question is only acknowledged. Calling it again returns
-- what the first call created and changes nothing.
create function public.approve_item(p_item_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_person uuid := app.require_staff();
  v_item public.extracted_items;
  v_task uuid; v_decision uuid; v_old uuid;
  v_follow jsonb := p->'follow_up';
  v_attention jsonb := p->'founder_attention';
  v_external boolean;
  v_stakeholder uuid; v_chaser uuid; v_attention_type text; v_attention_reason text;
  v_dep uuid; v_dep_text text;
  v_confirmed text[] := array(select jsonb_array_elements_text(coalesce(p->'confirmed', '[]'::jsonb)));
begin
  v_item := app.lock_item(p_item_id);

  if v_item.review_status = 'approved' then
    return jsonb_build_object('already_approved', true,
      'task_id', (select id from public.tasks where extracted_item_id = p_item_id),
      'decision_id', (select id from public.decisions where extracted_item_id = p_item_id));
  end if;
  if v_item.review_status <> 'pending_review' then
    perform app.refuse('Only items waiting for review can be approved. Refresh the page.');
  end if;

  v_item := app.apply_item_edits(v_item, p);

  if not v_item.evidence_verified then
    perform app.refuse('Select the supporting text in the notes before approving.');
  end if;

  if v_item.item_type = 'action' then
    if v_item.owner_person_id is null and not 'no_owner' = any(v_confirmed) then
      perform app.refuse('Choose an owner, or confirm there is none yet.');
    end if;
    if v_item.due_date is null and not 'no_date' = any(v_confirmed) then
      perform app.refuse('Set a due date, or confirm there is none.');
    end if;
    if v_item.due_date is not null and 'date_derived' = any(v_item.flags)
      and not 'derived_date' = any(v_confirmed) then
      perform app.refuse('Confirm the date that was worked out from the wording.');
    end if;

    v_external := 'external_commitment' = any(v_item.flags) or exists (
      select 1 from public.people where id = v_item.owner_person_id and kind = 'external');
    if jsonb_typeof(v_follow) = 'object' then
      v_stakeholder := nullif(v_follow->>'stakeholder_id', '')::uuid;
      v_chaser := nullif(v_follow->>'assigned_to', '')::uuid;
      if not exists (select 1 from public.people where id = v_stakeholder and kind = 'external' and is_active) then
        perform app.refuse('Choose the outside contact for the follow-up.');
      end if;
      if v_chaser is null and not 'no_chaser' = any(v_confirmed) then
        perform app.refuse('Choose who will follow up, or confirm it is unassigned.');
      end if;
      if v_chaser is not null and not exists (
        select 1 from public.people where id = v_chaser and kind = 'internal' and is_active) then
        perform app.refuse('Someone on the team has to follow up.');
      end if;
      if btrim(coalesce(v_follow->>'description', '')) = ''
        or char_length(v_follow->>'description') > 600 then
        perform app.refuse('Describe the follow-up in up to 600 characters.');
      end if;
    elsif v_external and not 'no_follow_up' = any(v_confirmed) then
      perform app.refuse('This involves an outside contact. Add a follow-up, or confirm none is needed.');
    end if;

    if jsonb_typeof(v_attention) = 'object' then
      v_attention_type := v_attention->>'type';
      v_attention_reason := btrim(coalesce(v_attention->>'reason', ''));
      if v_attention_type is null or v_attention_type not in ('decision','approval','action')
        or v_attention_reason = '' or char_length(v_attention_reason) > 600 then
        perform app.refuse('Say what the founder needs to do.');
      end if;
    end if;

    insert into public.tasks (title, source_meeting_id, extracted_item_id, owner_id, due_date,
      original_due_date, deadline_text, priority, founder_attention, attention_type,
      attention_reason, created_by, approved_by)
    values (v_item.description, v_item.meeting_id, v_item.id, v_item.owner_person_id, v_item.due_date,
      v_item.due_date, v_item.deadline_text, v_item.priority, v_attention_type is not null,
      v_attention_type, v_attention_reason, v_person, v_person)
    returning id into v_task;

    for v_dep in select distinct value::uuid
      from jsonb_array_elements_text(coalesce(p->'depends_on', '[]'::jsonb)) loop
      if not exists (select 1 from public.tasks where id = v_dep and status <> 'cancelled') then
        perform app.refuse('One of the tasks it waits for isn''t available. Refresh the page.');
      end if;
      insert into public.task_dependencies (task_id, depends_on_task_id) values (v_task, v_dep);
    end loop;
    v_dep_text := nullif(btrim(coalesce(p->>'external_dependency', '')), '');
    if v_dep_text is not null then
      if char_length(v_dep_text) > 600 then
        perform app.refuse('Keep the outside dependency under 600 characters.');
      end if;
      insert into public.task_dependencies (task_id, external_description) values (v_task, v_dep_text);
    end if;

    if jsonb_typeof(v_follow) = 'object' then
      insert into public.follow_ups (meeting_id, task_id, stakeholder_id, assigned_to, description, due_date)
      values (v_item.meeting_id, v_task, v_stakeholder, v_chaser, btrim(v_follow->>'description'),
        nullif(v_follow->>'due_date', '')::date);
    end if;

  elsif v_item.item_type = 'decision' then
    v_old := nullif(p->>'supersedes_decision_id', '')::uuid;
    if v_old is not null then
      perform 1 from public.decisions where id = v_old and status = 'active' for update;
      if not found then
        perform app.refuse('That earlier decision has already been replaced. Refresh the page.');
      end if;
      update public.decisions set status = 'superseded' where id = v_old;
    end if;
    insert into public.decisions (meeting_id, extracted_item_id, description, decision_owner_id, supersedes_decision_id)
    values (v_item.meeting_id, v_item.id, v_item.description, v_item.owner_person_id, v_old)
    returning id into v_decision;
  end if;

  -- what the reviewer confirmed is kept with the item, so history shows it was a human choice
  update public.extracted_items set review_status = 'approved', reviewed_by = v_person, reviewed_at = now(),
    review_note = nullif(array_to_string(v_confirmed, ','), '')
  where id = p_item_id;

  return jsonb_build_object('already_approved', false, 'task_id', v_task, 'decision_id', v_decision);
end $$;

-- Replace one item with two or more separate ones that share its source.
create function public.split_item(p_item_id uuid, p_parts jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_person uuid := app.require_staff(); v_item public.extracted_items; v_part jsonb;
  v_description text; v_owner uuid;
begin
  v_item := app.lock_item(p_item_id);
  if v_item.review_status = 'split' then  -- repeated click
    return (select count(*) from public.extracted_items where parent_item_id = p_item_id);
  end if;
  if v_item.review_status <> 'pending_review' then
    perform app.refuse('Only items waiting for review can be split. Refresh the page.');
  end if;
  if jsonb_typeof(p_parts) is distinct from 'array'
    or jsonb_array_length(p_parts) not between 2 and 6 then
    perform app.refuse('Split into two to six items.');
  end if;
  for v_part in select value from jsonb_array_elements(p_parts) loop
    v_description := btrim(coalesce(v_part->>'description', ''));
    if v_description = '' or char_length(v_description) > 500 then
      perform app.refuse('Describe each part in up to 500 characters.');
    end if;
    v_owner := nullif(v_part->>'owner_person_id', '')::uuid;
    if v_item.item_type not in ('action','decision') then v_owner := null; end if;
    perform app.require_person(v_owner);
    insert into public.extracted_items (meeting_id, extraction_run_id, parent_item_id, origin, item_type,
      description, source_evidence, evidence_start, evidence_end, evidence_verified, owner_person_id,
      deadline_text, due_date, priority, dependency_text, follow_up_text, flags)
    values (v_item.meeting_id, v_item.extraction_run_id, v_item.id, 'split', v_item.item_type,
      v_description, v_item.source_evidence, v_item.evidence_start, v_item.evidence_end,
      v_item.evidence_verified, v_owner, v_item.deadline_text, v_item.due_date, v_item.priority,
      v_item.dependency_text, v_item.follow_up_text,
      array(select f from unnest(v_item.flags) f where f not in
        ('missing_owner','ambiguous_owner','owner_not_in_notes','owner_not_matched')));
  end loop;
  update public.extracted_items set review_status = 'split', reviewed_by = v_person, reviewed_at = now()
  where id = p_item_id;
  return jsonb_array_length(p_parts);
end $$;

-- Add an item by hand from text in the notes. Works with or without the AI.
create function public.add_manual_item(p_meeting_id uuid, p_quote text, p_item_type text, p_description text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_notes text; v_pos int; v_id uuid; v_description text := btrim(coalesce(p_description, ''));
begin
  perform app.require_staff();
  select raw_notes into v_notes from public.meetings where id = p_meeting_id for update;
  if not found then raise exception 'Meeting not found' using errcode = 'P0002'; end if;
  if p_quote is null or btrim(p_quote) = '' or char_length(p_quote) > 1500 then
    perform app.refuse('Select up to 1,500 characters from the notes.');
  end if;
  v_pos := strpos(v_notes, p_quote);
  if v_pos = 0 then
    perform app.refuse('That text isn''t in the saved notes. Select it from the notes.');
  end if;
  if p_item_type is null or p_item_type not in ('action','decision','suggestion','open_question') then
    perform app.refuse('Choose a type.');
  end if;
  if v_description = '' or char_length(v_description) > 500 then
    perform app.refuse('Write a description of up to 500 characters.');
  end if;
  -- the same request sent twice returns the first item
  select id into v_id from public.extracted_items
  where meeting_id = p_meeting_id and origin = 'manual' and source_evidence = p_quote
    and description = v_description and review_status in ('pending_review','needs_clarification');
  if v_id is not null then return v_id; end if;
  insert into public.extracted_items (meeting_id, origin, item_type, description, source_evidence,
    evidence_start, evidence_end, evidence_verified)
  values (p_meeting_id, 'manual', p_item_type, v_description, p_quote,
    v_pos - 1, v_pos - 1 + char_length(p_quote), true)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function app.require_staff(), app.refuse(text), app.lock_item(uuid), app.require_person(uuid),
  app.apply_item_edits(public.extracted_items, jsonb) from public, anon, authenticated;
revoke all on function public.save_review_item(uuid, jsonb), public.set_review_status(uuid, text, text),
  public.approve_item(uuid, jsonb), public.split_item(uuid, jsonb),
  public.add_manual_item(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.save_review_item(uuid, jsonb), public.set_review_status(uuid, text, text),
  public.approve_item(uuid, jsonb), public.split_item(uuid, jsonb),
  public.add_manual_item(uuid, text, text, text) to authenticated;
