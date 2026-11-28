# ATLAST Execution Desk

Meeting-to-Execution System, built as an internship assignment prototype.
This is not an official ATLAST system. Use synthetic data only.

**Status:** login, role-based access, meeting capture, AI extraction and discussion-point drafts, human review
with approval, the tracker, member task updates, the Overview, the Follow-ups page
and daily reminders are built.

**Live site:** https://atlast-execution-desk.netlify.app (sign-in needed; logins
are shared privately).

## Documentation

- [`docs/ATLAST-Execution-Desk-Documentation.pdf`](docs/ATLAST-Execution-Desk-Documentation.pdf): 6-page guide: use, review, automation, AI limits, sustainability, runbook. Its source and build script are in `docs/documentation/`
- [`docs/acceptance-tests.md`](docs/acceptance-tests.md): what was tested, where, and the limits
- [`evaluation/RESULTS.md`](evaluation/RESULTS.md): scored AI runs on the sample meetings

## Pages

| Page | Who | What it does |
|---|---|---|
| `/login` | everyone | Sign in. There is no sign-up. |
| `/overview` | founder, coordinator | What needs attention, from saved records. Their landing page |
| `/meetings` | founder, coordinator | List, add, view and edit meetings |
| `/review` | founder, coordinator | Check each item beside its source, then approve it |
| `/tracker` | founder, coordinator | Filter, add and edit tasks, manage dependencies and follow-ups, export CSV |
| `/follow-ups` | founder, coordinator | Follow-ups with outside contacts, and the reminder drafts |
| `/my-tasks` | any signed-in user | Update your own tasks and ask for the founder's help |
| `/status` | everyone | Supabase connection check |

The app uses only the publishable key and acts as the signed-in user. Pages and
server actions check the role, and database access rules enforce it.

Meeting notes are saved as typed. The only change is that line breaks are made
consistent. They are not trimmed.

## AI extraction

Set `GEMINI_API_KEY` (server only) in `.env.local`. Without it, meeting capture
still works and the two AI buttons are switched off. `GEMINI_MODEL` is optional;
the default is `gemini-3.5-flash-lite`.

The meeting title, date, notes and participants (names, team role or type of
outside contact) are sent to Google Gemini. Emails are not sent. On the free tier Google
may use this content to improve its products, so use synthetic data only.

What the app does with a reply:

- The whole reply is rejected if it does not match the expected format.
- The database checks each quote against the saved notes.
- The AI copies deadline wording; fixed app rules work out the date.
- An owner or deadline whose words are not in the notes is removed and flagged.
  This does not prove the AI picked the right person, so a person must review.
- A first name shared by two people is left unmatched.
- Extraction creates suggestions only, never tasks.
- A failed run is recorded and leaves the notes and earlier suggestions alone.

Run `npm test` for the checks that do not need the AI service. Scored live runs,
including the misses, are in [`evaluation/RESULTS.md`](evaluation/RESULTS.md).

One unscored check on the live site (28 November 2026, `gemini-3.5-flash-lite`,
prompt `extract-v2`) used two sentences. The AI labelled "Someone needs to
recheck the battery enclosure fit" as an open question. It should arguably be an
action with no owner or date. No owner or date was invented. A reviewer can change
the type. Until then, an unreviewed open question is not listed under the
Overview's unverified commitments, so check the Review page too.

### Discussion points

On **New meeting** and **Edit meeting**, **Draft with AI** proposes key discussion
points. It sends only the title and notes. The draft is shown as unchecked, and
nothing is stored unless a person adds it to the box and saves the meeting. Typed
text is never replaced. Without the AI, type the points by hand. This uses a
separate instruction from item extraction. Its quality has **not** been scored.

### Notes edited after a run

Each AI run keeps its own copy of the notes it read. If the saved notes differ
from the latest successful run's copy, the meeting and review pages say the run is
out of date. A suggestion whose sentence is no longer in the notes is flagged on
the review screen. It can still be approved after a person checks it, and it keeps
its original sentence.

## Review and approval

Nothing becomes a task until the founder or coordinator approves it, one item at
a time. A reviewer can correct, reject, ask for clarification, split, or add an
item from text in the notes (this works without the AI).

The database enforces these rules, not only the screen:

- Approving an action creates one task linked to its meeting and source item.
  Approving it again, even at the same moment, returns that task.
- The task, its dependencies and its follow-up are saved together or not at all.
- The supporting quote must be exact text from the notes.
- A missing owner or date, a worked-out date, an unassigned follow-up person, or
  skipping a follow-up for an outside commitment each needs a confirmation.
- A new decision can replace an earlier one. The earlier record is kept.
- The AI's original reply for an item is never overwritten.

## Tracker and task updates

| Action | Founder, coordinator | Member |
|---|---|---|
| Change status, record a blocker, complete | any task | own tasks |
| Ask the founder for help | any task | own tasks |
| Add, edit, cancel, reopen | yes | no |
| Manage dependencies and follow-ups, export CSV | yes | no |

Only the founder can answer a founder request. Answering it does not change the
task's status.

- Blocked needs a reason or an unfinished dependency. When everything a task waits
  for is done, it shows **Ready to unblock**; a person changes the status.
- Cancelling needs a reason and a choice for each open follow-up. Tasks waiting
  for a cancelled task are flagged. Reopening needs a reason.
- The app has no delete. A dependency or follow-up is resolved or closed and kept.
- If someone else changed a task after you opened it, saving your edit is refused.
- Changing a task never changes the meeting notes or the AI's original suggestion.
- A task's history is written by the database. A change made outside the app is
  shown as **Changed directly in the database**. Manual corrections to the demo
  data are listed in [`docs/data-corrections.md`](docs/data-corrections.md).
- CSV export uses the filters on screen. Cells that a spreadsheet could read as a
  formula are made plain text. The export is not a full backup.

"Today" is the date in India.

## Overview

| View | What it lists |
|---|---|
| Needs founder | Open founder requests. The one holding up the most unfinished tasks comes first, then the earliest due date |
| Overdue | Unfinished tasks due before today |
| Blocked | Tasks with Blocked status; they can also be overdue |
| Due soon | Unfinished tasks due today or in the next three days |
| External follow-ups | Every open follow-up with an outside contact |
| Unverified commitments | Actions waiting for review, plus any item marked Needs clarification, with the age of its meeting |
| Pending actions | Count of Pending, In Progress and Blocked tasks |

The views overlap, so their counts are not meant to be added up. Only the founder
can answer a request. Answering closes the request; it does not approve or
complete the task.

## Daily reminders

Every day at 8:00 AM India time the database builds a list of draft messages.
**Nothing is sent.** A person copies a draft, sends it, then marks it as handled.
The job uses no AI and no outside service.

- It covers unfinished tasks and open follow-ups that are overdue or due within
  three days. Undated work gets no reminder.
- Drafts are addressed to a team member, never to an outside contact. If nobody is
  assigned, the draft says so.
- When a task and its linked follow-up share a date, only the follow-up gets one.
- There is one reminder for each task or follow-up, type and due date. Running
  again adds no duplicates, and a handled reminder is not created again. Work that
  was due soon and is now overdue gets a new overdue reminder.
- A reminder that no longer applies is marked **Out of date**. Completing,
  cancelling or changing a date in the app does this at once; the next run covers
  other changes. A reminder comes back if it applies again.
- Marking one as handled does not change the task or follow-up.
- Each run is recorded. If a run fails, no reminder changes are kept, the failure
  is recorded, and the job can be run again.
- The founder or coordinator can select **Run now**. The page shows the last
  successful run and warns if none has succeeded since the latest 8:00 AM
  (allowing 30 minutes).

### If the daily run stops

1. Open **Follow-ups > Reminders** and select **Run now**. The Overview and
   Tracker work from saved records and do not depend on this job.
2. In the Supabase SQL editor, check the schedule and recent runs:

   ```sql
   select jobname, schedule, active from cron.job;
   select run_date, status, summary, error_message, completed_at
   from public.automation_runs order by completed_at desc limit 10;
   ```

   The schedule is `30 2 * * *` in GMT. Re-running the file ending
   `_reminder_schedule.sql` restores it without adding a second job.
   `cron.job_run_details` shows whether the scheduler ran. It can say it succeeded
   when the app's own run failed, so check `automation_runs` too.
3. Supabase can pause a Free plan project after a week of low activity
   ([Supabase guide](https://supabase.com/docs/guides/platform/free-project-pausing)).
   Do not rely on the daily job to prevent this. A paused project runs nothing;
   resume it from the Supabase dashboard (possible for 90 days).

## Demo reset, backup and restore

Both scripts are run by hand in the Supabase SQL editor. The app cannot run them.
**Both erase current records**, so each does nothing until you change `'NO'` to
`'ERASE'` on its `v_confirm` line. Each is one statement: if a step fails, nothing
changes. Do not commit the edited line.

`supabase/reset_demo.sql` keeps people and logins, erases everything else and loads
the three fictional meetings. It needs the demo accounts to be linked.

- The reset day (India time) stands in for 25 November 2026, the third meeting's
  date. All dates move together, including those written in the notes.
- **No AI result is loaded or imitated.** Meetings 1 and 2 have sample reviews
  prepared by the script, stored as manual items and labelled in their discussion
  points. Their history names the demo coordinator at the time of the reset.
- Meeting 3 is not extracted. Extract and review it to see the real AI step.
- No reminders or job runs are loaded. Select **Run now** to build reminders.
- The prepared records follow the expected sample results. They are not evidence
  of AI accuracy; see `evaluation/RESULTS.md` for scored runs.
- The files in `samples/` keep their original dates.

Expected straight after a reset, and unchanged for the next two days if nobody
edits anything:

| Where | Expected |
|---|---|
| Overview | 1 needs founder, 4 overdue, 1 blocked, 1 due soon |
| Overview | 2 external follow-ups, 1 unverified commitment, 10 pending actions |
| Reminders, after Run now | 5: 4 overdue, 1 due soon |

### Saved copies

Before erasing, the reset saves meetings, AI runs, items, decisions, tasks,
follow-ups, reminders, job runs and history in `demo_backup.snapshots`.
`supabase/restore_demo.sql` replaces the current records with the **latest** copy.
A second reset makes the demo state the latest copy; older rows stay in the table.

These copies are inside the same database, so they are lost if the project is
deleted. They do not include people or logins, and restoring assumes the same
people and database structure. For a copy outside Supabase, run this and save the
result privately:

```sql
select id, taken_at, data from demo_backup.snapshots order by id desc limit 1;
```

The restore script reads the table, not a downloaded file. The tracker's CSV export
is not a backup.

To test both scripts on a local PostgreSQL (never Supabase), from `supabase/`:
`bash tests/reset_tests.sh`. Set `PSQL` if you need connection options.

## Run locally

Requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Fill in `.env.local` with the project URL and publishable key from the Supabase
dashboard, then open http://localhost:3000.

Never commit `.env.local`. Never use a Supabase secret or service-role key in a
variable that starts with `NEXT_PUBLIC_`.

## Database

For a new Supabase project:

1. Turn off **Allow new users to sign up** (Authentication > Sign In / Providers).
   Do this first, so nobody else can register the demo addresses.
2. In the SQL editor, run the files in `supabase/migrations/` in filename order.
3. Run `supabase/seed.sql` to add the fictional people.
4. Under Authentication > Users, create `founder@example.com`,
   `coordinator@example.com` and `member@example.com`, each with its own strong
   password and marked as confirmed.
5. Run `supabase/link_demo_users.sql`. It should list three linked accounts.

Passwords are shared privately and never committed.

### Access rules

- Founder and coordinator can read all records. A member cannot read task,
  meeting or follow-up tables directly; `my_tasks()` returns only their own tasks,
  with the approved source sentence and the names needed to understand them.
- Signed-in users cannot write to any table directly. Changes go through database
  functions that check who is calling.
- Accounts that are not linked to a person see nothing.
- Supabase's advisor warns that signed-in users can run these functions with
  elevated rights. This is intended; each one checks or limits access by caller.
- A new table must enable row-level security and revoke the default grants, as in
  the access migration.

### Access tests

`supabase/tests/access_tests.sql` checks roles and constraints, then rolls
everything back. Run it after `seed.sql` and before linking demo accounts.
`tests/extraction_tests.sql`, `tests/review_tests.sql` and
`tests/tracker_tests.sql` and `tests/reminders_tests.sql` test those functions on
a local database. Do not run them on a project with linked demo accounts.

`tests/local_stub.sql` is only for testing on a plain local PostgreSQL. Never run
it on Supabase.

## Checks

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Deploy on Netlify

Build settings come from `netlify.toml`.

1. Set up the database first (see **Database** above).
2. In Netlify, import this repository.
3. Under **Project configuration > Environment variables**, add:

   | Variable | Notes |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key only |
   | `GEMINI_API_KEY` | Server only. Select **Contains secret values**, set the **Production** value and keep the **Functions** scope |
   | `GEMINI_MODEL` | Optional |

   Leave the Gemini key's local development value empty, because Netlify does not
   treat that value as secret
   ([Netlify guide](https://docs.netlify.com/build/environment-variables/secrets-controller/)).
   With only a Production value, deploy previews and branch deploys get no key.
4. Deploy. A changed variable takes effect only after a new deploy.
5. If a **Powered by Netlify** badge covers the page, check
   **Project configuration > General > Powered by Netlify badge**. Whether it can
   be turned off depends on the plan
   ([Netlify guide](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/)).

### Updating the live site

With builds active, a push to the production branch (`main`) can deploy
automatically. A commit message containing `[skip netlify]` skips that, and the
next commit without it deploys the skipped changes too. To deploy by hand, use the
trigger button on the project's **Deploys** page, then check the commit shown.

When last checked (28 November 2026), a successful production deploy on the Free
plan used 15 of 300 monthly credits, and site traffic and server use also use
credits
([Netlify guide](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)).
Check the current limits and the team's balance first. Do not add a paid plan
without approval.

### After a deploy

- In a private window, the site shows the app's sign-in page.
- A member sees only My Tasks. `/overview`, `/meetings` and `/tracker` are
  refused, and `/tracker/export` downloads nothing.
- The founder and coordinator Overview loads.
- **Run now** twice adds no reminders the second time, if nothing changed between.
- To check AI extraction, use a short fictional meeting. This adds records.
