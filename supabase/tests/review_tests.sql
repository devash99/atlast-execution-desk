-- Tests for the review functions. Rolled back: leaves nothing behind. Any failure stops the script.
-- For a local database with local_stub.sql, the migrations and seed.sql. It links its own test logins,
-- so do not run it on a project where the demo accounts are already linked.
begin;
create temp table results (n serial, name text) on commit drop;
grant all on results to anon, authenticated;
grant usage on sequence results_n_seq to anon, authenticated;
create function pg_temp.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAILED: %', name; end if;
  insert into results(name) values (name);
end $$;
create function pg_temp.fails(stmt text, code text, name text) returns void language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if sqlstate = code then insert into results(name) values (name); return; end if;
    raise exception 'FAILED: % (got % %)', name, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % (statement succeeded)', name;
end $$;
create function pg_temp.as_user(uid text) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', uid, 'role','authenticated')::text, true) $$;
grant execute on function pg_temp.ok(boolean,text), pg_temp.fails(text,text,text), pg_temp.as_user(text) to anon, authenticated;

insert into auth.users (id, email) values
 ('aaaaaaaa-0000-4000-8000-000000000001','t-admin@test.invalid'),
 ('aaaaaaaa-0000-4000-8000-000000000002','t-coord@test.invalid'),
 ('aaaaaaaa-0000-4000-8000-000000000003','t-member@test.invalid');
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000001', app_role='admin' where full_name='Meera Rao';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000002', app_role='coordinator' where full_name='Karthik Menon';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000003', app_role='member' where full_name='Sana Qureshi';
create function pg_temp.who(n text) returns uuid language sql security definer as $$ select id from public.people where full_name=n $$;

set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
create temp table m on commit drop as select public.save_meeting('t', date '2026-11-17','Engineering',
  E'Café ☕ notes.\nSana will draft the diagram.\nAnil will send the quote.\nPlan A is decided.\nPlan B replaces it.', array[pg_temp.who('Karthik Menon')]) as id;
grant select on m to anon, authenticated;
select public.record_extraction((select id from m), (select raw_notes from public.meetings where id=(select id from m)),
 't','t','t','raw', null, '[
 {"item_type":"action","description":"Draft","source_evidence":"Sana will draft the diagram.","flags":["date_derived"]},
 {"item_type":"action","description":"Quote","source_evidence":"Anil will send the quote.","flags":["external_commitment"]},
 {"item_type":"action","description":"Fake","source_evidence":"Sana will ship it Friday.","flags":["quote_not_found"]},
 {"item_type":"decision","description":"Plan A","source_evidence":"Plan A is decided.","flags":[]},
 {"item_type":"decision","description":"Plan B","source_evidence":"Plan B replaces it.","flags":[]},
 {"item_type":"suggestion","description":"Idea","source_evidence":"Café ☕ notes.","flags":[]}]');

create function pg_temp.id(d text) returns uuid language sql as $$ select id from public.extracted_items where description=d order by created_at limit 1 $$;
-- values the review screen would send
create function pg_temp.v(d text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('item_type', item_type, 'description', description, 'owner_person_id', owner_person_id,
    'due_date', due_date, 'priority', priority, 'source_evidence', source_evidence) || extra
  from public.extracted_items where id = pg_temp.id(d) $$;
create function pg_temp.approve(d text, extra jsonb default '{}') returns jsonb language sql as
  $$ select public.approve_item(pg_temp.id(d), pg_temp.v(d, extra)) $$;
grant execute on function pg_temp.who(text), pg_temp.id(text), pg_temp.v(text,jsonb), pg_temp.approve(text,jsonb) to authenticated, anon;

-- missing details need explicit confirmation
select pg_temp.fails($q$select pg_temp.approve('Draft')$q$, 'RV001', 'missing owner is refused');
select pg_temp.fails($q$select pg_temp.approve('Draft','{"confirmed":["no_owner"]}')$q$, 'RV001', 'missing date is refused');
select pg_temp.fails($q$select pg_temp.approve('Draft', jsonb_build_object('owner_person_id', pg_temp.who('Sana Qureshi'), 'due_date','2026-11-20'))$q$, 'RV001', 'worked-out date must be confirmed');
select pg_temp.ok((select count(*)=0 from public.tasks) and (select owner_person_id is null and due_date is null and review_status='pending_review' from public.extracted_items where description='Draft'), 'refused approval saves nothing');

create temp table r on commit drop as select pg_temp.approve('Draft', jsonb_build_object('owner_person_id', pg_temp.who('Sana Qureshi'), 'due_date','2026-11-20','priority','High','confirmed', array['derived_date'])) as first;
grant select on r to authenticated;
select pg_temp.ok((select count(*)=1 from public.tasks t where t.owner_id=pg_temp.who('Sana Qureshi') and due_date='2026-11-20' and original_due_date='2026-11-20' and status='pending' and source_meeting_id=(select id from m) and approved_by=pg_temp.who('Karthik Menon')), 'approval creates one traceable task');
create temp table r2 on commit drop as select public.approve_item(pg_temp.id('Draft'), pg_temp.v('Draft','{"description":"Changed"}')) as second;
select pg_temp.ok((select (second->>'already_approved')::boolean and second->>'task_id' = first->>'task_id' from r, r2), 'second approval returns the same task');
select pg_temp.ok((select count(*)=1 from public.tasks) and (select title='Draft' from public.tasks), 'second approval adds and changes nothing');
select pg_temp.fails($q$select public.save_review_item(pg_temp.id('Draft'), pg_temp.v('Draft'))$q$, 'RV001', 'approved item cannot be edited');
select pg_temp.fails($q$select public.set_review_status(pg_temp.id('Draft'),'rejected')$q$, 'RV001', 'approved item cannot be rejected');

-- false quote
select pg_temp.fails($q$select pg_temp.approve('Fake','{"confirmed":["no_owner","no_date"]}')$q$, 'RV001', 'false quote blocks approval');
select pg_temp.fails($q$select pg_temp.approve('Fake','{"confirmed":["no_owner","no_date"],"source_evidence":"Still invented."}')$q$, 'RV001', 'another invented quote is refused');
select public.save_review_item(pg_temp.id('Fake'), pg_temp.v('Fake','{"source_evidence":"Sana will draft the diagram."}'));
select pg_temp.ok((select e.evidence_verified and not 'quote_not_found'=any(e.flags) and substr(n.raw_notes, e.evidence_start+1, e.evidence_end-e.evidence_start)=e.source_evidence from public.extracted_items e join public.meetings n on n.id=e.meeting_id where e.id=pg_temp.id('Fake')), 'real selected text verifies the item at the right position');

-- outside commitment: follow-up and chaser are the reviewer's choice
select pg_temp.fails($q$select pg_temp.approve('Quote','{"confirmed":["no_owner","no_date"]}')$q$, 'RV001', 'outside commitment needs a follow-up decision');
select pg_temp.fails($q$select pg_temp.approve('Quote', jsonb_build_object('confirmed', array['no_owner','no_date'], 'follow_up', jsonb_build_object('stakeholder_id', pg_temp.who('Anil Kapoor'), 'description','Chase')))$q$, 'RV001', 'unassigned chaser must be confirmed');
select pg_temp.fails($q$select pg_temp.approve('Quote', jsonb_build_object('confirmed', array['no_owner','no_date','no_chaser'], 'follow_up', jsonb_build_object('stakeholder_id', pg_temp.who('Sana Qureshi'), 'description','Chase')))$q$, 'RV001', 'follow-up contact must be outside the team');
select pg_temp.fails($q$select pg_temp.approve('Quote', jsonb_build_object('confirmed', array['no_owner','no_date'], 'follow_up', jsonb_build_object('stakeholder_id', pg_temp.who('Anil Kapoor'), 'assigned_to', pg_temp.who('Anil Kapoor'), 'description','Chase')))$q$, 'RV001', 'an outside contact cannot be the chaser');
select pg_temp.fails($q$select pg_temp.approve('Quote', jsonb_build_object('confirmed', array['no_owner','no_date','no_follow_up'], 'depends_on', array[gen_random_uuid()]))$q$, 'RV001', 'unknown dependency is refused');
select pg_temp.ok((select count(*)=1 from public.tasks) and (select count(*)=0 from public.follow_ups), 'a failure part way through leaves no half-made records');
select pg_temp.approve('Quote', jsonb_build_object('owner_person_id', pg_temp.who('Anil Kapoor'), 'due_date','2026-11-23',
  'depends_on', array[(select first->>'task_id' from r)], 'external_dependency','Price list',
  'follow_up', jsonb_build_object('stakeholder_id', pg_temp.who('Anil Kapoor'), 'assigned_to', pg_temp.who('Karthik Menon'), 'description','Chase if not received', 'due_date','2026-11-23'),
  'founder_attention', '{"type":"approval","reason":"Approve spend"}'::jsonb));
select pg_temp.ok((select count(*)=1 from public.follow_ups f join public.tasks t on t.id=f.task_id where t.title='Quote' and f.assigned_to=pg_temp.who('Karthik Menon')), 'one task with one linked follow-up');
select pg_temp.ok((select count(*)=2 from public.task_dependencies d join public.tasks t on t.id=d.task_id where t.title='Quote'), 'task and outside dependencies saved');
select pg_temp.ok((select founder_attention and attention_type='approval' from public.tasks where title='Quote'), 'founder attention saved when the reviewer confirms it');

-- decisions
select pg_temp.approve('Plan A');
select pg_temp.approve('Plan B', jsonb_build_object('supersedes_decision_id', (select id from public.decisions where description='Plan A')));
select pg_temp.ok((select status='superseded' and description='Plan A' from public.decisions where description='Plan A') and (select status='active' and supersedes_decision_id is not null from public.decisions where description='Plan B'), 'new decision supersedes the old one, which is kept');
select pg_temp.ok((select count(*)=2 from public.tasks), 'decisions create no tasks');

-- suggestion: clarify, return, acknowledge
select pg_temp.fails($q$select public.set_review_status(pg_temp.id('Idea'),'needs_clarification','  ')$q$, 'RV001', 'clarification needs a note');
select public.set_review_status(pg_temp.id('Idea'),'needs_clarification','Who meant this?');
select pg_temp.fails($q$select pg_temp.approve('Idea')$q$, 'RV001', 'item needing clarification cannot be approved');
select public.set_review_status(pg_temp.id('Idea'),'pending_review');
select pg_temp.approve('Idea');
select pg_temp.ok((select review_status='approved' from public.extracted_items where id=pg_temp.id('Idea')) and (select count(*)=2 from public.tasks) and (select count(*)=2 from public.decisions), 'acknowledging creates nothing else');

-- manual items and split
select pg_temp.fails($q$select public.add_manual_item((select id from m),'Not in the notes','action','x')$q$, 'RV001', 'manual item needs real text');
select pg_temp.ok(public.add_manual_item((select id from m),'Sana will draft the diagram.','action','Two jobs') = public.add_manual_item((select id from m),'Sana will draft the diagram.','action','Two jobs'), 'adding twice gives one manual item');
select pg_temp.fails($q$select public.split_item(pg_temp.id('Two jobs'),'[{"description":"only one"}]')$q$, 'RV001', 'split needs two parts');
select pg_temp.fails($q$select public.split_item(pg_temp.id('Two jobs'),'[{"description":"ok"},{"description":" "}]')$q$, 'RV001', 'empty part rejects the split');
select pg_temp.ok((select count(*)=0 from public.extracted_items where parent_item_id is not null), 'rejected split leaves no parts');
select pg_temp.ok(public.split_item(pg_temp.id('Two jobs'),'[{"description":"Part one"},{"description":"Part two"}]')=2 and public.split_item(pg_temp.id('Two jobs'),'[{"description":"a"},{"description":"b"}]')=2, 'repeated split makes no extra parts');
select pg_temp.approve('Part one','{"confirmed":["no_owner","no_date"]}');
select pg_temp.approve('Part two','{"confirmed":["no_owner","no_date"]}');
select pg_temp.ok((select count(*)=4 from public.tasks), 'each part can create its own task');
select pg_temp.fails($q$select pg_temp.approve('Two jobs','{"confirmed":["no_owner","no_date"]}')$q$, 'RV001', 'split parent cannot be approved');

-- re-extraction after review
select public.record_extraction((select id from m), (select raw_notes from public.meetings where id=(select id from m)), 't','t','t','raw', null, '[{"item_type":"action","description":"Draft again","source_evidence":"Sana will draft the diagram.","flags":[]}]');
select pg_temp.ok((select review_status='approved' from public.extracted_items where id=pg_temp.id('Draft')) and (select count(*)=4 from public.tasks) and (select 'possible_duplicate'=any(flags) from public.extracted_items where description='Draft again'), 're-extraction keeps approved work and flags a likely duplicate');

-- who may call
select pg_temp.fails($q$insert into public.tasks(title, created_by) values ('x', pg_temp.who('Karthik Menon'))$q$, '42501', 'staff cannot insert a task directly');
select pg_temp.fails($q$update public.extracted_items set review_status='approved'$q$, '42501', 'staff cannot change review status directly');
select pg_temp.fails($q$select app.apply_item_edits((select e from public.extracted_items e limit 1), '{}')$q$, '42501', 'internal helper cannot be called');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.ok((pg_temp.approve('Draft again','{"confirmed":["no_owner","no_date"]}')->>'task_id') is not null, 'founder can approve');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.fails($q$select public.approve_item(gen_random_uuid(),'{}')$q$, '42501', 'member cannot approve');
select pg_temp.fails($q$select public.save_review_item(gen_random_uuid(),'{}')$q$, '42501', 'member cannot edit');
select pg_temp.fails($q$select public.set_review_status(gen_random_uuid(),'rejected')$q$, '42501', 'member cannot reject');
select pg_temp.fails($q$select public.split_item(gen_random_uuid(),'[]')$q$, '42501', 'member cannot split');
select pg_temp.fails($q$select public.add_manual_item((select id from m),'Plan A is decided.','action','x')$q$, '42501', 'member cannot add items');
set local role anon;
select pg_temp.fails($q$select public.approve_item(gen_random_uuid(),'{}')$q$, '42501', 'signed-out caller is refused');
reset role;
select count(*) as tests_passed from results;
rollback;
