-- Demo reset. ERASES every meeting, task, decision, follow-up, reminder, run and history
-- record, then loads the three fictional sample meetings. People and logins are kept.
-- Run it by hand in the Supabase SQL editor. The app cannot run it.
--
-- To run it, change 'NO' to 'ERASE' on the v_confirm line.
--
-- A copy of the old records is saved first in demo_backup.snapshots, inside the same
-- database. supabase/restore_demo.sql brings the latest copy back.
--
-- Dates: the reset day (in India) plays the part of 25 November 2026, the date of the third
-- meeting. Every date moves by the same number of days, including those written in the
-- notes, so quotes and due dates still match.
--
-- No AI result is loaded. Meetings 1 and 2 get sample reviews prepared by this script. They
-- are stored as manual items, and each meeting's discussion points say so on screen.
-- Meeting 3 is left for you to extract with the real AI.
-- The script uses the same database functions as the app, acting as the demo
-- coordinator, so their history names the coordinator at the time of the reset.
--
-- It is one statement: if any step fails, nothing changes.
do $reset$
declare
  v_confirm text := 'NO';

  -- the tests may fix the reset day; normally it is today in India
  v_today date := coalesce(nullif(current_setting('demo.today', true), '')::date,
                           (now() at time zone 'Asia/Kolkata')::date);
  v_shift integer;
  v_user uuid;
  v_claims text := current_setting('request.jwt.claims', true);
  v_notes text[] := array[
$n$Prototype integration review

1. Fuel cell stack mounting
Sana walked through the current mounting layout. Access to the hydrogen line fittings is tight once the side panel is on.
Meera asked whether the ultracapacitor module should sit under the seat or behind the stack. No answer yet, thermal inputs are needed first.

2. Power electronics
Sana will prepare the fuel cell to battery wiring diagram and Rahul Verma will write the ultracapacitor switching test plan, both by {D:2026-11-24}. Both are high priority.

3. Mounting bracket
Rahul Nair will finish the revised bracket CAD by {W:2026-11-20}.
Bracket fabrication is blocked until Meera approves the revised bracket design.
Karthik will place the fabrication order once the design is approved.

4. Demo planning
Decided: the first pilot-readiness demo will be a static bench demo, with no ride segment.

5. Other
Someone should tidy up the shared test log.
Rahul to look at the sensor mounting next week.$n$,
$n$Hydrogen components supplier check-in

Quote and documents
Anil said Vellora will send the revised quote for the regulator and fittings by {D:2026-11-23}. Karthik will chase him if it has not arrived.
Anil also agreed to share the material and pressure-rating datasheets for the fittings. No date was given.
Priya will complete the safety document pack. She cannot finish it without those datasheets.

Lead time
Anil said that if the order is confirmed this month, he will try to prioritise our batch.

Alternatives
Sana said we should explore another supplier for seals.
Karthik will prepare a comparison sheet of the old and revised quotes after the revised quote arrives.

Internal
Priya will draft the checklist of documents a testing lab may ask for, by {D:2026-11-27}.
Open: do we need a leak-test report from the supplier, or do we arrange the test ourselves? To be confirmed.$n$,
$n$Mentor and incubator progress review

Progress
The team presented prototype integration progress and the pending supplier documents.
Dr. Sheikh suggested showing the safety approach before showing any performance material.

Demo format
Meera decided to change the earlier plan: the pilot-readiness demo will now include a short controlled ride segment along with the bench demo, but only if an internal safety review is signed off first.
Meera will confirm who will lead that safety review by {D:2026-11-30}.

Incubator update
Joseph asked for photos of the current bench setup with the next progress update. Priya will send him the update with the photos by {D:2026-12-01}.
Meera needs to approve the progress update before Priya sends it.

Budget
Karthik asked for a decision on whether to pay for an external leak test. Meera said she will decide after seeing both options.

Mentor
Dr. Sheikh said she might be able to introduce us to someone at a testing lab. Karthik will follow up with her on {D:2026-11-28}.

Outreach
Priya will confirm the venue requirements for the awareness session with Nisha from Paper Lantern Collective by {W:2026-11-30}.$n$];
  v_text text;
  v_date date;
  i integer;
  m1 uuid; m2 uuid; m3 uuid;
  t_wiring uuid; t_testplan uuid; t_cad uuid; t_design uuid; t_order uuid; t_quote uuid;
begin
  if v_confirm is distinct from 'ERASE' then
    raise exception 'Nothing was changed. To erase and reload the demo, set v_confirm to ERASE.';
  end if;
  select auth_user_id into v_user from public.people
  where app_role = 'coordinator' and auth_user_id is not null and is_active
  order by full_name limit 1;
  if v_user is null then
    raise exception 'Nothing was changed. Link the demo accounts first (link_demo_users.sql).';
  end if;
  v_shift := v_today - date '2026-11-25';

  -- {D:date} becomes "24 November" and {W:date} becomes "Friday", both moved by v_shift
  for i in 1..3 loop
    v_text := v_notes[i];
    for v_date in select generate_series(date '2026-11-17', date '2026-12-01', interval '1 day')::date loop
      v_text := replace(v_text, '{D:' || v_date || '}', to_char(v_date + v_shift, 'FMDD FMMonth'));
      v_text := replace(v_text, '{W:' || v_date || '}', to_char(v_date + v_shift, 'FMDay'));
    end loop;
    if v_text ~ '\{[DW]:' then raise exception 'A date in the sample notes was not filled in.'; end if;
    v_notes[i] := v_text;
  end loop;

  -- keep a copy of what is about to be erased
  create schema if not exists demo_backup;
  revoke all on schema demo_backup from public;
  create table if not exists demo_backup.snapshots (
    id bigint generated always as identity primary key,
    taken_at timestamptz not null default now(),
    data jsonb not null
  );
  alter table demo_backup.snapshots enable row level security;
  revoke all on demo_backup.snapshots from public;
  insert into demo_backup.snapshots (data) select jsonb_build_object(
    'meetings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.meetings x),
    'meeting_participants', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.meeting_participants x),
    'extraction_runs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.extraction_runs x),
    'extracted_items', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.extracted_items x),
    'decisions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.decisions x),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.tasks x),
    'task_dependencies', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.task_dependencies x),
    'follow_ups', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.follow_ups x),
    'reminders', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.reminders x),
    'automation_runs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.automation_runs x),
    'activity_logs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.activity_logs x));

  truncate public.reminders, public.automation_runs, public.activity_logs, public.follow_ups,
    public.task_dependencies, public.tasks, public.decisions, public.extracted_items,
    public.extraction_runs, public.meeting_participants, public.meetings;

  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);

  -- helpers live only for this run
  create or replace function pg_temp.d(n date) returns text language sql as
    $f$ select (n + (coalesce(nullif(current_setting('demo.today', true), '')::date,
      (now() at time zone 'Asia/Kolkata')::date) - date '2026-11-25'))::text $f$;
  create or replace function pg_temp.says(n date) returns text language sql as
    $f$ select to_char(pg_temp.d(n)::date, 'FMDD FMMonth') $f$;
  create or replace function pg_temp.who(n text) returns uuid language plpgsql as
    $f$ declare v uuid; begin select id into strict v from public.people where full_name = n; return v; end $f$;
  create or replace function pg_temp.meeting(title text, day date, category text, notes text, points text,
    needs text, names text[]) returns uuid language sql as
    $f$ select public.save_meeting(title, pg_temp.d(day)::date, category, notes,
      (select array_agg(pg_temp.who(x)) from unnest(names) x), points, needs, null) $f$;
  -- one prepared item: added from an exact quote, then approved through the normal review rules
  create or replace function pg_temp.item(meeting uuid, kind text, description text, quote text,
    extra jsonb default '{}') returns uuid language plpgsql as
    $f$
    declare v_item uuid; v_result jsonb;
    begin
      v_item := public.add_manual_item(meeting, quote, kind, description);
      v_result := public.approve_item(v_item, jsonb_build_object('item_type', kind,
        'description', description, 'source_evidence', quote,
        'confirmed', '["no_owner","no_date","no_chaser","no_follow_up"]'::jsonb) || extra);
      return (v_result->>'task_id')::uuid;
    end $f$;
  create or replace function pg_temp.owner(n text, day date default null, priority text default null)
    returns jsonb language sql as
    $f$ select jsonb_build_object('owner_person_id', pg_temp.who(n),
      'due_date', case when day is null then null else pg_temp.d(day) end, 'priority', priority) $f$;

  -- meeting 1: reviewed
  m1 := pg_temp.meeting('Prototype integration review', '2026-11-17', 'Engineering', v_notes[1],
    'Sample meeting. Its reviewed records were prepared by the reset script, not extracted by AI.' || chr(10) ||
    'Fuel cell stack mounting and access to hydrogen line fittings' || chr(10) || 'Wiring diagram and ultracapacitor switching test plan' || chr(10) || 'Revised mounting bracket and its approval' || chr(10) || 'Format of the first pilot-readiness demo', null, array['Meera Rao', 'Karthik Menon', 'Sana Qureshi', 'Rahul Verma', 'Rahul Nair']);
  perform pg_temp.item(m1, 'open_question', 'Where should the ultracapacitor module sit? Thermal inputs are needed first.',
    'Meera asked whether the ultracapacitor module should sit under the seat or behind the stack.');
  t_wiring := pg_temp.item(m1, 'action', 'Prepare the fuel cell to battery wiring diagram',
    'Sana will prepare the fuel cell to battery wiring diagram', pg_temp.owner('Sana Qureshi', '2026-11-24', 'High'));
  t_testplan := pg_temp.item(m1, 'action', 'Write the ultracapacitor switching test plan',
    'Rahul Verma will write the ultracapacitor switching test plan', pg_temp.owner('Rahul Verma', '2026-11-24', 'High'));
  t_cad := pg_temp.item(m1, 'action', 'Finish the revised bracket CAD',
    'Rahul Nair will finish the revised bracket CAD by ' || to_char(pg_temp.d('2026-11-20')::date, 'FMDay') || '.',
    pg_temp.owner('Rahul Nair', '2026-11-20'));
  t_design := pg_temp.item(m1, 'action', 'Approve the revised bracket design',
    'Bracket fabrication is blocked until Meera approves the revised bracket design.',
    pg_temp.owner('Meera Rao') || jsonb_build_object('depends_on', jsonb_build_array(t_cad),
      'founder_attention', jsonb_build_object('type', 'approval',
        'reason', 'Bracket fabrication cannot start until the revised design is approved.')));
  t_order := pg_temp.item(m1, 'action', 'Place the fabrication order',
    'Karthik will place the fabrication order once the design is approved.',
    pg_temp.owner('Karthik Menon') || jsonb_build_object('depends_on', jsonb_build_array(t_design)));
  perform public.update_task_status(t_order, 'blocked', 'Waiting for the bracket design to be approved.');
  perform pg_temp.item(m1, 'decision', 'The first pilot-readiness demo will be a static bench demo, with no ride segment',
    'the first pilot-readiness demo will be a static bench demo, with no ride segment.');
  perform pg_temp.item(m1, 'suggestion', 'Someone should tidy up the shared test log',
    'Someone should tidy up the shared test log.');
  -- left unsettled on purpose: two people are called Rahul
  perform public.set_review_status(
    public.add_manual_item(m1, 'Rahul to look at the sensor mounting next week.', 'action', 'Look at the sensor mounting'),
    'needs_clarification', 'Two people are called Rahul. Which one, and by what date?');

  -- meeting 2: reviewed
  m2 := pg_temp.meeting('Hydrogen components supplier check-in', '2026-11-20', 'Supplier and procurement', v_notes[2],
    'Sample meeting. Its reviewed records were prepared by the reset script, not extracted by AI.' || chr(10) ||
    'Revised quote for the regulator and fittings' || chr(10) || 'Datasheets needed for the safety document pack' || chr(10) || 'Lead time and alternative seal suppliers' || chr(10) || 'Document checklist and leak-test report', 'Karthik to chase the revised quote if it has not arrived', array['Karthik Menon', 'Sana Qureshi', 'Priya Das', 'Anil Kapoor']);
  t_quote := pg_temp.item(m2, 'action', 'Vellora to send the revised quote for the regulator and fittings',
    'Anil said Vellora will send the revised quote for the regulator and fittings by ' || pg_temp.says('2026-11-23') ||
    '. Karthik will chase him if it has not arrived.',
    pg_temp.owner('Anil Kapoor', '2026-11-23') || jsonb_build_object('follow_up', jsonb_build_object(
      'stakeholder_id', pg_temp.who('Anil Kapoor'), 'assigned_to', pg_temp.who('Karthik Menon'),
      'due_date', pg_temp.d('2026-11-23'),
      'description', 'If the revised quote has not arrived after ' || pg_temp.says('2026-11-23') || ', chase Anil')));
  perform pg_temp.item(m2, 'action', 'Anil to share the material and pressure-rating datasheets for the fittings',
    'Anil also agreed to share the material and pressure-rating datasheets for the fittings. No date was given.',
    pg_temp.owner('Anil Kapoor') || jsonb_build_object('follow_up', jsonb_build_object(
      'stakeholder_id', pg_temp.who('Anil Kapoor'), 'assigned_to', null, 'due_date', null,
      'description', 'Get the fitting datasheets from Anil')));
  perform pg_temp.item(m2, 'action', 'Complete the safety document pack',
    'Priya will complete the safety document pack. She cannot finish it without those datasheets.',
    pg_temp.owner('Priya Das') || '{"external_dependency": "Fitting datasheets from Vellora"}'::jsonb);
  perform pg_temp.item(m2, 'suggestion', 'If the order is confirmed this month, Anil will try to prioritise the batch',
    'Anil said that if the order is confirmed this month, he will try to prioritise our batch.');
  perform pg_temp.item(m2, 'suggestion', 'Explore another supplier for seals',
    'Sana said we should explore another supplier for seals.');
  perform pg_temp.item(m2, 'action', 'Prepare a comparison sheet of the old and revised quotes',
    'Karthik will prepare a comparison sheet of the old and revised quotes after the revised quote arrives.',
    pg_temp.owner('Karthik Menon') || jsonb_build_object('depends_on', jsonb_build_array(t_quote)));
  perform pg_temp.item(m2, 'action', 'Draft the checklist of documents a testing lab may ask for',
    'Priya will draft the checklist of documents a testing lab may ask for, by ' || pg_temp.says('2026-11-27') || '.',
    pg_temp.owner('Priya Das', '2026-11-27'));
  perform pg_temp.item(m2, 'open_question', 'Do we need a leak-test report from the supplier, or do we arrange the test ourselves?',
    'do we need a leak-test report from the supplier, or do we arrange the test ourselves? To be confirmed.');

  -- meeting 3: saved only. Extract and review it in the app.
  m3 := pg_temp.meeting('Mentor and incubator progress review', '2026-11-25', 'Mentor and incubator', v_notes[3],
    'Sample meeting, not yet reviewed. Open it and select Extract to try the AI.', null, array['Meera Rao', 'Karthik Menon', 'Priya Das', 'Farah Sheikh', 'Joseph Mathew']);

  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  raise notice 'Demo reset for %. A copy of the earlier records was saved.', v_today;
end
$reset$;

-- what was loaded
select (select count(*) from public.meetings) as meetings,
  (select count(*) from public.tasks) as tasks,
  (select count(*) from public.extraction_runs) as ai_runs,
  (select count(*) from demo_backup.snapshots) as saved_copies;
