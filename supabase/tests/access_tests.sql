-- Role and constraint tests. Everything runs in one transaction and is rolled
-- back, so no test data or test logins remain. Any failure stops the script.
-- Needs seed.sql, and no real logins linked to Meera, Karthik or Sana yet.
begin;

create temp table results (n serial, name text) on commit drop;
grant all on results to anon, authenticated;
grant usage on sequence results_n_seq to anon, authenticated;

create function pg_temp.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAILED: %', name; end if;
  insert into results(name) values (name);
end $$;
-- passes only if the statement fails with the expected SQLSTATE
create function pg_temp.fails(stmt text, code text, name text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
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
 ('aaaaaaaa-0000-4000-8000-000000000001','t-founder@test.invalid'),
 ('aaaaaaaa-0000-4000-8000-000000000002','t-coord@test.invalid'),
 ('aaaaaaaa-0000-4000-8000-000000000003','t-member@test.invalid'),
 ('aaaaaaaa-0000-4000-8000-000000000099','t-stranger@test.invalid');
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000001', app_role='admin' where full_name='Meera Rao';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000002', app_role='coordinator' where full_name='Karthik Menon';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000003', app_role='member' where full_name='Sana Qureshi';

-- coordinator saves a meeting
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
create temp table m on commit drop as
 select public.save_meeting('Access test', date '2026-11-17','Engineering',
  E'Secret full notes.\nSana will draft the diagram.',
  array['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003']::uuid[]) as id;
grant select on m to anon, authenticated;
select pg_temp.ok((select count(*)=1 from public.meetings where id=(select id from m)), 'coordinator saves and reads a meeting');
select pg_temp.ok((select count(*)=2 from public.meeting_participants where meeting_id=(select id from m)), 'participants saved without duplicates');
select pg_temp.ok((select count(*)=1 from public.activity_logs where entity_type='meetings' and entity_id=(select id from m)
  and actor_id='00000000-0000-4000-8000-000000000002'), 'database records who created the meeting');
select public.save_meeting('Access test edited', date '2026-11-17','Engineering','Edited notes.',
  array['00000000-0000-4000-8000-000000000001']::uuid[], null, null, (select id from m));
select pg_temp.ok((select count(*)=1 from public.meeting_participants where meeting_id=(select id from m)), 'edit replaces participants');
select pg_temp.ok((select old_values->>'raw_notes' like 'Secret full notes.%' from public.activity_logs
  where entity_type='meetings' and entity_id=(select id from m) and action='update'), 'earlier notes are kept in history');
select pg_temp.fails($q$select public.save_meeting('x',current_date,'Engineering','n', array[]::uuid[])$q$, '23514', 'meeting needs a participant');
select pg_temp.fails($q$select public.save_meeting('x',current_date,'Engineering','   ', array['00000000-0000-4000-8000-000000000001']::uuid[])$q$, '23514', 'meeting needs notes');
select pg_temp.fails($q$insert into public.tasks(title,created_by) values('x','00000000-0000-4000-8000-000000000002')$q$, '42501', 'staff cannot insert tasks directly');
select pg_temp.fails($q$update public.meetings set raw_notes='x'$q$, '42501', 'staff cannot update tables directly');
select pg_temp.fails($q$delete from public.activity_logs$q$, '42501', 'history cannot be deleted');
select pg_temp.fails($q$insert into public.activity_logs(entity_type,entity_id,action) values('x',gen_random_uuid(),'x')$q$, '42501', 'history cannot be forged');
select pg_temp.fails($q$update public.people set app_role='admin'$q$, '42501', 'coordinator cannot change roles');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*)>=1 from public.meetings), 'founder reads meetings');
reset role;

-- fixtures a later approval function will create
insert into public.extracted_items(id, meeting_id, origin, item_type, description, source_evidence, evidence_start, evidence_end, evidence_verified, review_status)
 select 'bbbbbbbb-0000-4000-8000-000000000001', id,'manual','action','Draft diagram','Edited notes.',0,13,true,'approved' from m;
insert into public.tasks(id,title,source_meeting_id,extracted_item_id,owner_id,created_by)
 select 'cccccccc-0000-4000-8000-000000000001','Draft diagram',id,'bbbbbbbb-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002' from m;
insert into public.tasks(id,title,owner_id,created_by) values
 ('cccccccc-0000-4000-8000-000000000002','Someone else''s task','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002'),
 ('cccccccc-0000-4000-8000-000000000003','Third task',null,'00000000-0000-4000-8000-000000000002');

-- constraints
select pg_temp.fails($q$insert into public.tasks(title,source_meeting_id,extracted_item_id,created_by) select 'dup',id,'bbbbbbbb-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002' from m$q$, '23505', 'one item cannot create two tasks');
select pg_temp.fails($q$insert into public.tasks(title,extracted_item_id,created_by) values('x',gen_random_uuid(),'00000000-0000-4000-8000-000000000002')$q$, '23514', 'sourced task needs its meeting');
select pg_temp.fails($q$update public.tasks set status='cancelled' where id='cccccccc-0000-4000-8000-000000000003'$q$, '23514', 'cancelling needs a reason');
select pg_temp.fails($q$update public.tasks set status='completed' where id='cccccccc-0000-4000-8000-000000000003'$q$, '23514', 'completion needs who and when');
select pg_temp.fails($q$update public.tasks set founder_attention=true where id='cccccccc-0000-4000-8000-000000000003'$q$, '23514', 'founder attention needs type and reason');
insert into public.task_dependencies(task_id,depends_on_task_id) values
 ('cccccccc-0000-4000-8000-000000000002','cccccccc-0000-4000-8000-000000000001'),
 ('cccccccc-0000-4000-8000-000000000003','cccccccc-0000-4000-8000-000000000002');
select pg_temp.fails($q$insert into public.task_dependencies(task_id,depends_on_task_id) values('cccccccc-0000-4000-8000-000000000001','cccccccc-0000-4000-8000-000000000003')$q$, '23514', 'dependency loop rejected');
select pg_temp.fails($q$insert into public.task_dependencies(task_id) values('cccccccc-0000-4000-8000-000000000001')$q$, '23514', 'dependency needs a prerequisite');
select pg_temp.fails($q$update public.people set app_role='member' where full_name='Anil Kapoor'$q$, '23514', 'external people cannot get access');
insert into public.reminders(task_id,kind,target_due_date,draft_message) values('cccccccc-0000-4000-8000-000000000001','overdue','2026-11-27','x');
select pg_temp.fails($q$insert into public.reminders(task_id,kind,target_due_date,draft_message) values('cccccccc-0000-4000-8000-000000000001','overdue','2026-11-27','x')$q$, '23505', 'no duplicate reminder');

-- member
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*)=0 from public.meetings), 'member cannot read meetings or notes');
select pg_temp.ok((select count(*)=0 from public.tasks), 'member cannot read the task table');
select pg_temp.ok((select count(*)=0 from public.extracted_items) and (select count(*)=0 from public.activity_logs)
  and (select count(*)=0 from public.reminders) and (select count(*)=0 from public.decisions), 'member cannot read items, history, reminders or decisions');
select pg_temp.ok((select count(*)=1 and min(full_name)='Sana Qureshi' from public.people), 'member reads only own profile');
select pg_temp.ok((select count(*)=1 and min(title)='Draft diagram' and min(source_evidence)='Edited notes.' from public.my_tasks()), 'member sees only own task with approved source');
select pg_temp.fails($q$select public.save_meeting('x',current_date,'Engineering','n', array['00000000-0000-4000-8000-000000000001']::uuid[])$q$, '42501', 'member cannot save meetings');
select pg_temp.fails($q$update public.tasks set owner_id=null$q$, '42501', 'member cannot update tasks directly');
select pg_temp.fails($q$update public.people set app_role='admin' where full_name='Sana Qureshi'$q$, '42501', 'member cannot promote themselves');

-- signed in but not linked to a person
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000099');
select pg_temp.ok((select count(*)=0 from public.people) and (select count(*)=0 from public.meetings)
  and (select count(*)=0 from public.my_tasks()), 'unlinked account sees nothing');
select pg_temp.fails($q$select public.save_meeting('x',current_date,'Engineering','n', array['00000000-0000-4000-8000-000000000001']::uuid[])$q$, '42501', 'unlinked account cannot save');
reset role;

-- deactivated staff lose access
update public.people set is_active=false where full_name='Karthik Menon';
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*)=0 from public.meetings) and (select count(*)=0 from public.people), 'deactivated coordinator sees nothing');
reset role;

-- not signed in
set local role anon;
select set_config('request.jwt.claims','{}',true);
select pg_temp.fails($q$select * from public.meetings$q$, '42501', 'visitor cannot read meetings');
select pg_temp.fails($q$select * from public.people$q$, '42501', 'visitor cannot read people');
select pg_temp.fails($q$select * from public.my_tasks()$q$, '42501', 'visitor cannot call member view');
select pg_temp.fails($q$select public.save_meeting('x',current_date,'Engineering','n', array[]::uuid[])$q$, '42501', 'visitor cannot call save');
reset role;

select count(*) as tests_passed, string_agg(name, '; ' order by n) as names from results;
rollback;
