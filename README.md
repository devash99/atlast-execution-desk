# ATLAST Execution Desk

Meeting-to-Execution System, built as an internship assignment prototype.
This is not an official ATLAST system. Use synthetic data only.

**Status:** login, role-based access, meeting capture, AI extraction, human review
with approval, the tracker, member task updates and the Overview are built. The
Follow-ups page and daily reminders are not built yet.

## Pages

| Page | Who | What it does |
|---|---|---|
| `/login` | everyone | Sign in. There is no sign-up. |
| `/overview` | founder, coordinator | What needs attention, from saved records. Their landing page |
| `/meetings` | founder, coordinator | List, add, view and edit meetings |
| `/review` | founder, coordinator | Check each item beside its source, then approve it |
| `/tracker` | founder, coordinator | Filter, add and edit tasks, manage dependencies and follow-ups, export CSV |
| `/my-tasks` | any signed-in user | Update your own tasks and ask for the founder's help |
| `/status` | everyone | Supabase connection check |

The app uses only the publishable key and acts as the signed-in user. Pages and
server actions check the role, and database access rules enforce it.

Meeting notes are saved as typed. The only change is that line breaks are made
consistent. They are not trimmed.

## AI extraction

Set `GEMINI_API_KEY` (server only) in `.env.local`. Without it, meeting capture
still works and the Extract button is switched off. `GEMINI_MODEL` is optional;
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
`tests/tracker_tests.sql` test those functions on a local database. Do not run them on a project with linked demo accounts.

`tests/local_stub.sql` is only for testing on a plain local PostgreSQL. Never run
it on Supabase.

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Deploy on Netlify

Import this repository in Netlify and add the two variables from `.env.example`.
Build settings come from `netlify.toml`.
