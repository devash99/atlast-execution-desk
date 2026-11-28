-- Tests for the reminder job. Rolled back: leaves nothing behind. Any failure stops the script.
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

-- dates relative to today in India, so these tests don't go out of date
create function pg_temp.day(n int) returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date + n $$;
create function pg_temp.run() returns jsonb language sql as $$ select public.run_reminders_now() $$;
create function pg_temp.rem(p_title text) returns text language sql security definer as $$
  select coalesce(string_agg(r.kind||':'||r.status, ',' order by r.created_at, r.kind), '') from public.reminders r
  left join public.follow_ups f on f.id=r.follow_up_id
  join public.tasks t on t.id=coalesce(r.task_id, f.task_id) where t.title=p_title and r.task_id is not null $$;
create function pg_temp.frem(d text) returns text language sql security definer as $$
  select coalesce(string_agg(r.kind||':'||r.status, ',' order by r.created_at, r.kind), '') from public.reminders r
  join public.follow_ups f on f.id=r.follow_up_id where f.description=d $$;
create function pg_temp.msg(n text) returns text language sql security definer as $$
  select draft_message from public.reminders where task_id=pg_temp.t(n) and status='open' $$;
create function pg_temp.rid(n text) returns uuid language sql security definer as $$
  select id from public.reminders where task_id=pg_temp.t(n) order by (status='open') desc, created_at limit 1 $$;
create function pg_temp.fid(d text) returns uuid language sql security definer as $$ select id from public.follow_ups where description=d $$;
create function pg_temp.make(title text, owner text, due int) returns uuid language sql as $$
  select public.save_task(null, jsonb_build_object('title',title,'owner_id',case when owner is null then null else pg_temp.who(owner) end,
    'due_date',case when due is null then null else pg_temp.day(due) end)) $$;
create function pg_temp.follow(task text, d text, due int, chaser text) returns uuid language sql as $$
  select public.save_follow_up(null, pg_temp.t(task), jsonb_build_object('stakeholder_id',pg_temp.who('Anil Kapoor'),
    'assigned_to',case when chaser is null then null else pg_temp.who(chaser) end,'description',d,
    'due_date',case when due is null then null else pg_temp.day(due) end)) $$;
grant execute on function pg_temp.day(int), pg_temp.run(), pg_temp.rem(text), pg_temp.frem(text), pg_temp.msg(text), pg_temp.rid(text),
  pg_temp.fid(text), pg_temp.make(text,text,int), pg_temp.follow(text,text,int,text) to authenticated, anon;

set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000002');
select pg_temp.make('late','Sana Qureshi',-2);
select pg_temp.make('today','Sana Qureshi',0);
select pg_temp.make('edge','Anil Kapoor',3);
select pg_temp.make('far','Sana Qureshi',4);
select pg_temp.make('undated','Sana Qureshi',null);
select pg_temp.make('nobody',null,1);
select pg_temp.make('paired','Sana Qureshi',1);
select pg_temp.make('apart','Sana Qureshi',2);
select pg_temp.follow('paired','same day',1,'Karthik Menon');
select pg_temp.follow('apart','other day',-1,null);
select pg_temp.follow('far','undated chase',null,'Karthik Menon');

select pg_temp.ok((pg_temp.run()->>'created')::int = 7, 'first run creates one reminder for each thing due');
select pg_temp.ok(pg_temp.rem('late')='overdue:open' and pg_temp.rem('today')='due_soon:open', 'yesterday or earlier is overdue; today is due soon');
select pg_temp.ok(pg_temp.rem('edge')='due_soon:open' and pg_temp.rem('far')='' and pg_temp.rem('undated')='', 'three days ahead counts; four days and undated do not');
select pg_temp.ok(pg_temp.rem('paired')='' and pg_temp.frem('same day')='due_soon:open', 'same date: only the follow-up gets a reminder');
select pg_temp.ok(pg_temp.rem('apart')='due_soon:open' and pg_temp.frem('other day')='overdue:open', 'different dates: task and follow-up each get one');
select pg_temp.ok(pg_temp.frem('undated chase')='', 'an undated follow-up gets none');
select pg_temp.ok(pg_temp.msg('late') like 'Sana Qureshi, a reminder: "late" was due on %', 'a team owner is addressed');
select pg_temp.ok(pg_temp.msg('edge') like 'For our team to check with Anil Kapoor (%' and pg_temp.count($q$public.reminders r join public.tasks t on t.id=r.task_id where t.title='edge' and r.recipient_id is null$q$)=1, 'an outside owner is never the recipient');
select pg_temp.ok(pg_temp.msg('nobody') like 'Someone on our team needs to take this:%', 'no owner is said plainly');
select pg_temp.ok(pg_temp.count($q$public.reminders where draft_message like 'Nobody is assigned to this follow-up with Anil Kapoor%'$q$)=1, 'an unassigned follow-up is said plainly');

select pg_temp.ok((pg_temp.run()->>'created')::int = 0 and pg_temp.count('public.reminders')=7, 'running again adds no duplicates');
select pg_temp.ok(pg_temp.count($q$public.automation_runs where job_name='daily_reminders' and status='succeeded'$q$)=2, 'each run is recorded');

-- handling
select public.set_reminder_status(pg_temp.rid('late'),'handled');
select pg_temp.ok(pg_temp.rem('late')='overdue:handled' and (pg_temp.task('late')).status='pending', 'handled does not change the task');
select pg_temp.run();
select pg_temp.ok(pg_temp.rem('late')='overdue:handled' and pg_temp.count('public.reminders')=7, 'a handled reminder is not created again');
select public.set_reminder_status(pg_temp.rid('late'),'open');
select pg_temp.ok(pg_temp.count($q$public.reminders where status='open' and (handled_by is not null or handled_at is not null)$q$)=0, 'moving back clears who handled it');
select pg_temp.fails($q$select public.set_reminder_status(pg_temp.rid('late'),'obsolete')$q$, 'RV001', 'a person cannot set other statuses');

-- going out of date
select public.update_task_status(pg_temp.t('today'),'completed',null,true);
select pg_temp.ok(pg_temp.rem('today')='due_soon:obsolete', 'completing retires the reminder straight away');
select pg_temp.fails($q$select public.set_reminder_status(pg_temp.rid('today'),'handled')$q$, 'RV001', 'an out-of-date reminder cannot be handled');
select pg_temp.run();
select pg_temp.ok(pg_temp.rem('today')='due_soon:obsolete', 'it stays retired on the next run');
select public.reopen_task(pg_temp.t('today'),'not finished');
select pg_temp.ok((pg_temp.run()->>'restored')::int = 1 and pg_temp.rem('today')='due_soon:open', 'reopening brings the same reminder back');

-- the follow-up closing hands the obligation back to the task
select public.set_follow_up_status(pg_temp.fid('same day'),'done',null);
select pg_temp.run();
select pg_temp.ok(pg_temp.rem('paired')='due_soon:open' and pg_temp.frem('same day')='due_soon:obsolete', 'closing a same-date follow-up lets the task reminder appear');

-- a due soon reminder is replaced once the date has passed
reset role;
update public.tasks set due_date = pg_temp.day(-2) where title='apart';
set local role authenticated;
select pg_temp.run();
select pg_temp.ok(pg_temp.count($q$public.reminders r join public.tasks t on t.id=r.task_id where t.title='apart' and r.status='open' and r.kind='overdue'$q$)=1
  and pg_temp.count($q$public.reminders r join public.tasks t on t.id=r.task_id where t.title='apart' and r.status='obsolete'$q$)=1, 'the old date or kind is retired and the new one added');

-- a changed owner updates the open draft
select public.save_task(pg_temp.t('nobody'), jsonb_build_object('title','nobody','owner_id',pg_temp.who('Rahul Verma'),'due_date',pg_temp.day(1),'expected_updated_at',(pg_temp.task('nobody')).updated_at));
select pg_temp.run();
select pg_temp.ok(pg_temp.msg('nobody') like 'Rahul Verma, a reminder:%', 'an open draft follows a changed owner');

-- a failure leaves no partial work
reset role;
create temp table before_failure on commit drop as select id, status, draft_message from public.reminders;
update public.tasks set status='cancelled', cancel_reason='x' where title='late';
update public.tasks set due_date=pg_temp.day(0) where title='far';
create function pg_temp.break() returns trigger language plpgsql as $$ begin raise exception 'simulated failure'; end $$;
create trigger break_inserts before insert on public.reminders for each row execute function pg_temp.break();
set local role authenticated;
select pg_temp.ok((pg_temp.run()->>'failed')::boolean, 'a failed run says so');
reset role;
select pg_temp.ok(not exists (select id, status, draft_message from public.reminders except select * from before_failure)
  and (select count(*) from public.reminders)=(select count(*) from before_failure), 'a failed run changes no reminder');
select pg_temp.ok((select count(*) from public.automation_runs where status='failed' and error_message='simulated failure')=1, 'the failed run is recorded');
drop trigger break_inserts on public.reminders;
set local role authenticated;
select pg_temp.run();
select pg_temp.ok(pg_temp.rem('far')='due_soon:open' and pg_temp.rem('late') like '%obsolete', 'running again after a failure finishes the work');

-- the scheduled path, with no signed-in user
reset role;
select set_config('request.jwt.claims','',true);
select pg_temp.ok((app.run_reminders('schedule')->>'created')::int = 0, 'the scheduled run works without a signed-in user');

-- who may do what
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select pg_temp.ok(pg_temp.run() ? 'created', 'the founder can run it');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-000000000003');
select pg_temp.fails($q$select public.run_reminders_now()$q$, '42501', 'a member cannot run it');
select pg_temp.fails($q$select public.set_reminder_status(pg_temp.rid('today'),'handled')$q$, '42501', 'a member cannot handle reminders');
select pg_temp.ok((select count(*) from public.reminders)=0 and (select count(*) from public.automation_runs)=0, 'a member sees no reminders or runs');
select pg_temp.fails($q$select app.run_reminders('manual')$q$, '42501', 'the internal job cannot be called directly');
set local role anon;
select pg_temp.fails($q$select public.run_reminders_now()$q$, '42501', 'a signed-out visitor cannot run it');
reset role;
select count(*) as reminder_tests_passed from results;
rollback;
