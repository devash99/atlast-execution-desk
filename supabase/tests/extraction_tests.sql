-- Tests for record_extraction. Rolled back: leaves nothing behind. Any failure stops the script.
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
 ('aaaaaaaa-0000-4000-8000-000000000002','t-coord@test.invalid'),
 ('aaaaaaaa-0000-4000-8000-000000000003','t-member@test.invalid');
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000002', app_role='coordinator' where full_name='Karthik Menon';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000003', app_role='member' where full_name='Sana Qureshi';

set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
create temp table m on commit drop as select public.save_meeting('t', date '2026-11-17','Engineering',
  E'Café ☕ notes.\nSana will draft the diagram.', array['00000000-0000-4000-8000-000000000001']::uuid[]) as id;
grant select on m to anon, authenticated;
create function pg_temp.run(items text, err text default null) returns uuid language sql as $$
  select public.record_extraction((select id from m), E'Café ☕ notes.\nSana will draft the diagram.',
    'test','test-model','v-test','raw', err, items::jsonb) $$;
grant execute on function pg_temp.run(text,text) to authenticated;

select pg_temp.run('[
 {"item_type":"action","description":"Draft","source_evidence":"Sana will draft the diagram.","evidence_verified":false,"evidence_start":999,"flags":[]},
 {"item_type":"action","description":"Made up","source_evidence":"Sana will ship it Friday.","evidence_verified":true,"evidence_start":0,"flags":["quote_not_found"],"review_status":"approved"}]');
select pg_temp.ok((select evidence_verified and substr(m2.raw_notes, e.evidence_start+1, e.evidence_end-e.evidence_start)=e.source_evidence
  from public.extracted_items e join public.meetings m2 on m2.id=e.meeting_id where e.description='Draft'), 'real quote is verified at the right position');
select pg_temp.ok((select not evidence_verified and evidence_start is null from public.extracted_items where description='Made up'), 'false quote cannot claim to be verified');
select pg_temp.ok((select count(*)=2 from public.extracted_items where review_status='pending_review'), 'caller cannot create approved items');
select pg_temp.ok((select count(*)=0 from public.tasks), 'extraction creates no tasks');

select pg_temp.run('[]', 'The AI service failed.');
select pg_temp.ok((select count(*)=2 from public.extracted_items where review_status='pending_review'), 'failed run leaves earlier suggestions alone');
select pg_temp.ok((select count(*)=1 from public.extraction_runs where status='failed'), 'failed run is recorded');

reset role;
update public.extracted_items set review_status='rejected' where description='Draft';
set local role authenticated;
select pg_temp.run('[{"item_type":"action","description":"Draft again","source_evidence":"Sana will draft the diagram.","flags":[]}]');
select pg_temp.ok((select review_status='rejected' from public.extracted_items where description='Draft'), 're-extraction keeps reviewed items');
select pg_temp.ok((select review_status='superseded' from public.extracted_items where description='Made up'), 're-extraction replaces unreviewed items');
select pg_temp.ok((select 'possible_duplicate'=any(flags) from public.extracted_items where description='Draft again'), 'repeat of a reviewed item is flagged');

select pg_temp.fails($q$select pg_temp.run('[{"item_type":"action","description":"ok","flags":[]},{"item_type":"nonsense","description":"x","flags":[]}]')$q$, '23514', 'one bad item rejects the run');
select pg_temp.ok((select count(*)=3 from public.extraction_runs) and (select review_status='pending_review' from public.extracted_items where description='Draft again'), 'rejected run changes nothing');
select pg_temp.fails($q$select public.record_extraction((select id from m),'old notes','t','t','t',null,null,'[]')$q$, '40001', 'changed notes are rejected');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.fails($q$select pg_temp.run('[]')$q$, '42501', 'member cannot record extraction');
select pg_temp.ok((select count(*)=0 from public.extracted_items) and (select count(*)=0 from public.extraction_runs), 'member cannot read suggestions or runs');
set local role anon;
select pg_temp.fails($q$select public.record_extraction(gen_random_uuid(),'x','t','t','t',null,null,'[]')$q$, '42501', 'signed-out caller is refused');
reset role;
select count(*) as tests_passed from results;
rollback;
