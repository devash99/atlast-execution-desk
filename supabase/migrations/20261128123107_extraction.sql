-- Saves the result of one extraction run in a single transaction.
-- The database, not the caller, decides whether a quote is verified and where it is.
create function public.record_extraction(
  p_meeting_id uuid, p_notes_snapshot text, p_provider text, p_model_name text,
  p_prompt_version text, p_raw_output text, p_error_message text, p_items jsonb default '[]'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_person uuid := app.current_person_id();
  v_notes text; v_run uuid; v_item jsonb; v_quote text; v_pos int; v_flags text[];
  v_owner uuid;
begin
  if v_person is null or not app.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  -- the row lock makes two runs for one meeting happen one after the other
  select raw_notes into v_notes from public.meetings where id = p_meeting_id for update;
  if not found then raise exception 'Meeting not found' using errcode = 'P0002'; end if;
  if v_notes is distinct from p_notes_snapshot then
    raise exception 'The notes changed during extraction' using errcode = '40001';
  end if;

  insert into public.extraction_runs (meeting_id, status, notes_snapshot, provider, model_name,
    prompt_version, raw_output, error_message, completed_at, created_by)
  values (p_meeting_id, case when p_error_message is null then 'succeeded' else 'failed' end,
    v_notes, p_provider, p_model_name, p_prompt_version, p_raw_output, p_error_message, now(), v_person)
  returning id into v_run;

  -- a failed run is recorded and changes nothing else
  if p_error_message is not null then return v_run; end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 60 then
    raise exception 'Invalid items' using errcode = '23514';
  end if;

  -- suggestions nobody has reviewed are replaced; reviewed and manual items are kept
  update public.extracted_items set review_status = 'superseded'
  where meeting_id = p_meeting_id and origin = 'ai'
    and review_status in ('pending_review','needs_clarification');

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quote := nullif(v_item->>'source_evidence', '');
    v_pos := case when v_quote is null or btrim(v_quote) = '' then 0 else strpos(v_notes, v_quote) end;
    v_flags := array(select jsonb_array_elements_text(coalesce(v_item->'flags', '[]'::jsonb)));
    v_owner := (v_item->>'owner_person_id')::uuid;

    if exists (select 1 from public.extracted_items e
      where e.meeting_id = p_meeting_id and e.review_status in ('approved','rejected','split')
        and e.source_evidence = v_quote) then
      v_flags := array_append(v_flags, 'possible_duplicate');
    end if;

    insert into public.extracted_items (meeting_id, extraction_run_id, origin, item_type, description,
      source_evidence, evidence_start, evidence_end, evidence_verified, ai_original, owner_text,
      owner_person_id, deadline_text, due_date, priority, dependency_text, follow_up_text, flags,
      review_status)
    values (p_meeting_id, v_run, 'ai', v_item->>'item_type', v_item->>'description', v_quote,
      -- positions count characters from 0
      case when v_pos > 0 then v_pos - 1 end,
      case when v_pos > 0 then v_pos - 1 + char_length(v_quote) end,
      v_pos > 0, v_item->'ai_original', v_item->>'owner_text', v_owner,
      v_item->>'deadline_text', (v_item->>'due_date')::date, v_item->>'priority',
      v_item->>'dependency_text', v_item->>'follow_up_text', v_flags, 'pending_review');
  end loop;
  return v_run;
end $$;

revoke all on function public.record_extraction(uuid,text,text,text,text,text,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.record_extraction(uuid,text,text,text,text,text,text,jsonb)
  to authenticated;
