#!/usr/bin/env bash
# Tests reset_demo.sql and restore_demo.sql on a throwaway local database.
# It drops and recreates the database named below. It cannot reach Supabase.
# Run from the supabase folder:  PSQL="psql -h localhost -U postgres" bash tests/reset_tests.sh
set -euo pipefail
PSQL=${PSQL:-psql}
DB=atlast_reset_test
run() { $PSQL -X -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
$PSQL -X -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
for f in tests/local_stub.sql migrations/*.sql seed.sql; do run < "$f" >/dev/null; done

passed=0
ok() { # description, sql that must return t
  if [ "$(run -c "$2" | tail -1)" != "t" ]; then echo "FAILED: $1"; exit 1; fi
  passed=$((passed + 1))
}
confirmed() { sed "s/v_confirm text := 'NO';/v_confirm text := 'ERASE';/" "$1"; }
refused() { # description, sql file contents on stdin, expected words
  if out=$(run 2>&1); then echo "FAILED: $1 (it ran)"; exit 1; fi
  case "$out" in *"$2"*) passed=$((passed + 1)) ;; *) echo "FAILED: $1: $out"; exit 1 ;; esac
}
everything="select jsonb_build_object($(for t in meetings meeting_participants extraction_runs extracted_items decisions tasks task_dependencies follow_ups reminders automation_runs activity_logs; do printf "'%s', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.%s x)," "$t" "$t"; done | sed 's/,$//'))"

refused "without linked accounts it stops" "Link the demo accounts first" < <(confirmed reset_demo.sql)
run >/dev/null <<'SQL'
insert into auth.users (id, email) values
 ('aaaaaaaa-0000-4000-8000-000000000001','a@test.invalid'),('aaaaaaaa-0000-4000-8000-000000000002','c@test.invalid'),('aaaaaaaa-0000-4000-8000-000000000003','m@test.invalid');
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000001', app_role='admin' where full_name='Meera Rao';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000002', app_role='coordinator' where full_name='Karthik Menon';
update public.people set auth_user_id='aaaaaaaa-0000-4000-8000-000000000003', app_role='member' where full_name='Sana Qureshi';
-- earlier work that must survive in the saved copy, including a real-looking AI run
insert into public.meetings (id, title, meeting_date, category, raw_notes, created_by) values
 ('bbbbbbbb-0000-4000-8000-000000000001','Earlier work','2026-11-01','Internal',E'Line one.\n  Keep spacing. ', '00000000-0000-4000-8000-000000000002');
insert into public.extraction_runs (meeting_id, status, notes_snapshot, provider, model_name, prompt_version, raw_output, created_by)
 values ('bbbbbbbb-0000-4000-8000-000000000001','succeeded','Line one.','test','test-model','t1','{"a":1}','00000000-0000-4000-8000-000000000002');
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000002"}';
select public.save_task(null, '{"title":"Earlier task","due_date":"2026-11-02"}');
select public.run_reminders_now();
SQL
before=$(run -c "$everything")
refused "unchanged, it does nothing" "Nothing was changed" < reset_demo.sql
refused "restore, unchanged, does nothing" "Nothing was changed" < restore_demo.sql
refused "restore with no saved copy stops" "" < <(confirmed restore_demo.sql)
[ "$(run -c "$everything")" = "$before" ] || { echo "FAILED: a refused script changed records"; exit 1; }; passed=$((passed + 1))

check_loaded() { # reset day
  local d="date '$1'"
  ok "$1: three meetings, no AI runs" "select (select count(*) from meetings)=3 and (select count(*) from extraction_runs)=0"
  ok "$1: meeting dates move together" "select array_agg(meeting_date order by meeting_date) = array[$d-8, $d-5, $d] from meetings"
  ok "$1: every quote is exact text in its notes" "select count(*)=17 and bool_and(i.evidence_verified and substr(m.raw_notes, i.evidence_start+1, i.evidence_end-i.evidence_start)=i.source_evidence) from extracted_items i join meetings m on m.id=i.meeting_id"
  ok "$1: no unfilled or old dates remain" "select bool_and(raw_notes !~ '\{[DW]:') from meetings"
  ok "$1: written dates match the saved due dates" "select bool_and(strpos(m.raw_notes, to_char(t.due_date,'FMDD FMMonth'))>0 or strpos(m.raw_notes,'by '||to_char(t.due_date,'FMDay')||'.')>0) from tasks t join meetings m on m.id=t.source_meeting_id where t.due_date is not null"
  ok "$1: every task traces to its meeting and item" "select count(*)=10 and count(source_meeting_id)=10 and count(extracted_item_id)=10 from tasks"
  ok "$1: the third meeting is left untouched" "select count(*)=0 from extracted_items i join meetings m on m.id=i.meeting_id where m.meeting_date=$d"
  for day in "$d" "$d + 2"; do
    ok "$1: four overdue and one due soon on $day" "select count(*) filter (where due_date < $day)=4 and count(*) filter (where due_date between $day and $day + 3)=1 from tasks where status<>'completed'"
    ok "$1: five reminders on $day" "select count(*)=5 and count(follow_up_id)=1 and count(*) filter (where kind='overdue')=4 from app.wanted_reminders($day)"
  done
  ok "$1: one blocked, one founder request, one decision" "select (select count(*) from tasks where status='blocked')=1 and (select count(*) from tasks where founder_attention)=1 and (select count(*) from decisions where status='active')=1"
  ok "$1: two follow-ups and one item to clarify" "select (select count(*) from follow_ups where status='open')=2 and (select count(*) from extracted_items where review_status='needs_clarification')=1"
  ok "$1: four dependencies, none resolved" "select count(*)=4 and count(resolved_at)=0 from task_dependencies"
  ok "$1: history names the coordinator" "select count(*)>0 and bool_and(actor_id='00000000-0000-4000-8000-000000000002') from activity_logs"
  ok "$1: no reminders or runs are invented" "select (select count(*) from reminders)=0 and (select count(*) from automation_runs)=0"
}

(echo "set demo.today = '2026-11-28';"; confirmed reset_demo.sql) | run >/dev/null 2>&1
check_loaded 2026-11-28
ok "people and logins are kept" "select count(*)=10 and count(auth_user_id)=3 from people"
ok "the earlier records were saved" "select count(*)=1 and bool_and(jsonb_array_length(data->'extraction_runs')=1) from demo_backup.snapshots"
ok "signed-in and signed-out users cannot read saved copies" "select not has_schema_privilege('authenticated','demo_backup','usage') and not has_schema_privilege('anon','demo_backup','usage')"

confirmed restore_demo.sql | run >/dev/null
after=$(run -c "$everything")
[ "$after" = "$before" ] || { echo "FAILED: restore did not bring back the same records"; diff <(echo "$before") <(echo "$after") | head -c 600; exit 1; }
passed=$((passed + 1))
ok "triggers are switched back on" "select count(*)=0 from pg_trigger where not tgisinternal and tgenabled<>'O'"

for day in 2026-12-01 2026-12-05 2027-01-03 2027-03-02 2028-03-04; do
  (echo "set demo.today = '$day';"; confirmed reset_demo.sql) | run >/dev/null 2>&1
  check_loaded "$day"
done

# without an override, the reset day is today in India
confirmed reset_demo.sql | run >/dev/null 2>&1
ok "the default reset day is today in India" "select max(meeting_date)=(now() at time zone 'Asia/Kolkata')::date from meetings"
ok "the reset leaves no signed-in identity behind" "select coalesce(current_setting('request.jwt.claims', true),'')=''"
echo "reset_tests_passed: $passed"
