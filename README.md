# ATLAST Execution Desk

Meeting-to-Execution System, built as an internship assignment prototype.
This is not an official ATLAST system. Use synthetic data only.

**Status:** login, role-based access, meeting capture, AI extraction and human
review with approval are built. The tracker, member task updates, follow-up pages,
reminders and the Overview are not built yet. My Tasks is a placeholder.

## Pages

| Page | Who | What it does |
|---|---|---|
| `/login` | everyone | Sign in. There is no sign-up. |
| `/meetings` | founder, coordinator | List, add, view and edit meetings |
| `/review` | founder, coordinator | Check each item beside its source, then approve it |
| `/my-tasks` | any signed-in user | Placeholder |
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

- Founder and coordinator can read all records. Members cannot read tables
  directly; they get only their own tasks through `my_tasks()`.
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
`tests/extraction_tests.sql` and `tests/review_tests.sql` test those functions
on a local database. Do not run them on a project with linked demo accounts.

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
