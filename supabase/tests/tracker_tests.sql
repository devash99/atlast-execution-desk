-- Tests for the tracker functions. Rolled back: leaves nothing behind. Any failure stops the script.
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


-- helpers are created by the database owner, so they can look past row security
create function pg_temp.t(n text) returns uuid language sql security definer as $$ select id from public.tasks where title=n order by created_at limit 1 $$;
create function pg_temp.task(n text) returns public.tasks language sql security definer as $$ select * from public.tasks where id=pg_temp.t(n) $$;
create function pg_temp.count(q text) returns bigint language plpgsql security definer as $$ declare c bigint; begin execute 'select count(*) from '||q into c; return c; end $$;
grant execute on function pg_temp.t(text), pg_temp.task(text), pg_temp.count(text) to authenticated, anon;
-- tasks owned by different people, plus an outside contact
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select public.save_task(null, jsonb_build_object('title','A','owner_id',pg_temp.who('Sana Qureshi'),'due_date','2026-12-01'));
select public.save_task(null, jsonb_build_object('title','B','owner_id',pg_temp.who('Rahul Verma')));
select public.save_task(null, jsonb_build_object('title','C'));
select public.save_task(null, jsonb_build_object('title','A','owner_id',pg_temp.who('Sana Qureshi'),'due_date','2026-12-01'));
select pg_temp.ok(pg_temp.count($q$public.tasks where title='A'$q$)=1, 'a manual task sent twice is created once');
select pg_temp.ok((pg_temp.task('A')).source_meeting_id is null and (pg_temp.task('A')).original_due_date=date '2026-12-01', 'manual task has no source and keeps its first date');
select pg_temp.fails($q$select public.save_task(null, '{"title":"  "}')$q$, 'RV001', 'blank title is refused');
select pg_temp.fails($q$update public.tasks set title='x'$q$, '42501', 'staff cannot write the table directly');

-- editing
select pg_temp.fails($q$select public.save_task(pg_temp.t('A'), '{"title":"A","expected_updated_at":"2000-01-01T00:00:00Z"}')$q$, 'RV001', 'a stale edit is refused');
reset role;
insert into public.reminders (task_id, kind, target_due_date, draft_message) values (pg_temp.t('A'),'due_soon','2026-12-01','m');
set local role authenticated;
select public.save_task(pg_temp.t('A'), jsonb_build_object('title','A','owner_id',pg_temp.who('Sana Qureshi'),'due_date','2026-12-05','expected_updated_at',(pg_temp.task('A')).updated_at));
select pg_temp.ok((pg_temp.task('A')).due_date=date '2026-12-05' and (pg_temp.task('A')).original_due_date=date '2026-12-01', 'date change keeps the original date');
select pg_temp.ok(pg_temp.count($q$public.reminders where status='obsolete'$q$)=1, 'date change retires the old reminder');
select pg_temp.ok(pg_temp.count($q$public.activity_logs where entity_type='tasks' and action='update' and old_values->>'due_date'='2026-12-01' and new_values->>'due_date'='2026-12-05' and actor_id=pg_temp.who('Karthik Menon')$q$)=1, 'history records who changed the date');

-- blocked and dependencies
select pg_temp.fails($q$select public.update_task_status(pg_temp.t('A'),'blocked')$q$, 'RV001', 'blocked needs a reason or open dependency');
select public.add_dependency(pg_temp.t('A'), pg_temp.t('B'));
select public.add_dependency(pg_temp.t('A'), pg_temp.t('B'));
select pg_temp.ok(pg_temp.count('public.task_dependencies')=1, 'same link twice is one link');
select public.update_task_status(pg_temp.t('A'),'blocked');
select pg_temp.ok((pg_temp.task('A')).status='blocked', 'an open dependency allows Blocked');
select pg_temp.fails($q$select public.add_dependency(pg_temp.t('B'), pg_temp.t('A'))$q$, 'RV001', 'a loop is refused');
select pg_temp.fails($q$select public.add_dependency(pg_temp.t('A'), pg_temp.t('A'))$q$, 'RV001', 'self-dependency is refused');
select pg_temp.fails($q$select public.add_dependency(pg_temp.t('A'), pg_temp.t('B'), 'x')$q$, 'RV001', 'two kinds at once are refused');
select public.set_dependency_resolved((select id from public.task_dependencies), true);
select public.add_dependency(pg_temp.t('B'), pg_temp.t('A'));
select pg_temp.ok(pg_temp.count('public.task_dependencies')=2, 'after resolving a wrong link, the reverse can be added');
select pg_temp.fails($q$select public.set_dependency_resolved((select id from public.task_dependencies where task_id=pg_temp.t('A')), false)$q$, 'RV001', 'restoring a link that now loops is refused');
select public.add_dependency(pg_temp.t('C'), null, 'Datasheets');
select public.add_dependency(pg_temp.t('C'), null, ' datasheets ');
select pg_temp.ok(pg_temp.count($q$public.task_dependencies where external_description is not null$q$)=1, 'same outside dependency twice is one');

-- follow-ups
select pg_temp.fails($q$select public.save_follow_up(null, pg_temp.t('A'), jsonb_build_object('stakeholder_id',pg_temp.who('Rahul Nair'),'description','x'))$q$, 'RV001', 'follow-up contact must be outside the team');
select public.save_follow_up(null, pg_temp.t('A'), jsonb_build_object('stakeholder_id',pg_temp.who('Anil Kapoor'),'description','Chase','due_date','2026-12-02'));
select public.save_follow_up(null, pg_temp.t('A'), jsonb_build_object('stakeholder_id',pg_temp.who('Anil Kapoor'),'description','Chase','due_date','2026-12-02'));
select pg_temp.ok(pg_temp.count('public.follow_ups')=1, 'same follow-up twice is one');
reset role;
insert into public.reminders (follow_up_id, kind, target_due_date, draft_message) select id,'due_soon','2026-12-02','m' from public.follow_ups;
set local role authenticated;
select public.save_follow_up((select id from public.follow_ups), null, jsonb_build_object('stakeholder_id',pg_temp.who('Anil Kapoor'),'assigned_to',pg_temp.who('Karthik Menon'),'description','Chase the quote','due_date','2026-12-03'));
select pg_temp.ok(pg_temp.count($q$public.reminders where follow_up_id is not null and status='obsolete'$q$)=1, 'follow-up date change retires its reminder');

-- member: own tasks only
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) from public.my_tasks())=1 and (select title from public.my_tasks())='A', 'member sees only own task');
select pg_temp.ok((select count(*) from public.tasks)=0 and (select count(*) from public.activity_logs)=0 and (select count(*) from public.follow_ups)=0, 'member reads no tables directly');
select public.update_task_status(pg_temp.t('A'),'in_progress');
select pg_temp.ok((pg_temp.task('A')).status='in_progress' and (pg_temp.task('A')).blocked_reason is null, 'member updates own status');
select pg_temp.fails($q$select public.update_task_status(pg_temp.t('B'),'completed')$q$, '42501', 'member cannot update another task');
select pg_temp.fails($q$select public.update_task_status(pg_temp.t('A'),'cancelled')$q$, 'RV001', 'status function cannot cancel');
select pg_temp.fails($q$select public.cancel_task(pg_temp.t('A'),'r')$q$, '42501', 'member cannot cancel');
select pg_temp.fails($q$select public.save_task(pg_temp.t('A'),'{"title":"z"}')$q$, '42501', 'member cannot edit owner, date or priority');
select pg_temp.fails($q$select public.save_task(null,'{"title":"z"}')$q$, '42501', 'member cannot create tasks');
select pg_temp.fails($q$select public.add_dependency(pg_temp.t('A'),null,'x')$q$, '42501', 'member cannot add dependencies');
select pg_temp.fails($q$select public.set_follow_up_status(gen_random_uuid(),'done')$q$, '42501', 'member cannot manage follow-ups');
select pg_temp.fails($q$select app.lock_task(pg_temp.t('A'))$q$, '42501', 'helpers are not callable');
select pg_temp.fails($q$select public.request_founder_attention(pg_temp.t('B'),'action','r')$q$, '42501', 'member cannot ask on another task');
select public.request_founder_attention(pg_temp.t('A'),'decision','Pick a layout');
select public.request_founder_attention(pg_temp.t('A'),'decision','Pick a layout');
select pg_temp.ok((pg_temp.task('A')).founder_attention, 'member asks the founder on own task');
select pg_temp.fails($q$select public.respond_founder_attention(pg_temp.t('A'),'ok')$q$, '42501', 'member cannot answer');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.fails($q$select public.respond_founder_attention(pg_temp.t('A'),'ok')$q$, '42501', 'coordinator cannot answer');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.fails($q$select public.respond_founder_attention(pg_temp.t('A'),' ')$q$, 'RV001', 'empty answer is refused');
select public.respond_founder_attention(pg_temp.t('A'),'Use layout 2');
select pg_temp.ok(not (pg_temp.task('A')).founder_attention and (pg_temp.task('A')).attention_response='Use layout 2', 'founder answers and the answer is kept');

-- completion: member may complete own task; the follow-up stays open
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.fails($q$select public.update_task_status(pg_temp.t('A'),'completed')$q$, 'RV001', 'staff must confirm they checked the open follow-up');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select public.update_task_status(pg_temp.t('A'),'completed','Done');
select pg_temp.ok((pg_temp.task('A')).completed_by=pg_temp.who('Sana Qureshi') and (pg_temp.task('A')).completed_at is not null, 'completion records who and when');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.ok((select status from public.follow_ups)='open', 'completing a task leaves its follow-up open');
select pg_temp.fails($q$select public.update_task_status(pg_temp.t('A'),'pending')$q$, 'RV001', 'a closed task must be reopened');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.fails($q$select public.reopen_task(pg_temp.t('A'),'r')$q$, '42501', 'member cannot reopen');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.fails($q$select public.reopen_task(pg_temp.t('A'),'')$q$, 'RV001', 'reopen needs a reason');
select public.reopen_task(pg_temp.t('A'),'Not finished');
select pg_temp.ok((pg_temp.task('A')).status='pending' and (pg_temp.task('A')).completed_at is null and (pg_temp.task('A')).reopen_reason='Not finished', 'reopen keeps the reason');
select public.set_follow_up_status((select id from public.follow_ups),'done','Received');
select pg_temp.ok((pg_temp.task('A')).status='pending', 'closing a follow-up does not complete its task');
select public.set_follow_up_status((select id from public.follow_ups),'open');

-- cancellation
select pg_temp.fails($q$select public.cancel_task(pg_temp.t('A'),'')$q$, 'RV001', 'cancel needs a reason');
select pg_temp.fails($q$select public.cancel_task(pg_temp.t('A'),'Not needed')$q$, 'RV001', 'cancel needs a choice for each open follow-up');
reset role;
insert into public.reminders (task_id, kind, target_due_date, draft_message) values (pg_temp.t('A'),'overdue','2026-12-05','m');
set local role authenticated;
select public.cancel_task(pg_temp.t('A'),'Not needed', (select jsonb_build_object(id,'cancel') from public.follow_ups));
select pg_temp.ok((pg_temp.task('A')).status='cancelled' and (select status from public.follow_ups)='cancelled', 'cancel applies the follow-up choice');
select pg_temp.ok(pg_temp.count($q$public.reminders where status='open'$q$)=0, 'cancel retires open reminders');
select pg_temp.fails($q$select public.add_dependency(pg_temp.t('C'), pg_temp.t('A'))$q$, 'RV001', 'cannot start waiting on a cancelled task');
set local role anon;
select pg_temp.fails($q$select public.update_task_status(gen_random_uuid(),'completed')$q$, '42501', 'signed-out callers are refused');
reset role;
select count(*) as tracker_tests_passed from results;
rollback;
