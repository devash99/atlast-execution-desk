# Acceptance test record

Recorded 28 November 2026, with the scheduled run added on 29 November (India time). "Local" means a plain local PostgreSQL
running the project's migrations, with stand-ins for Supabase sign-in, the data
API and the AI service. It is not Supabase and not the live site. All data is
fictional.

## The ten tests in the frozen plan

| Test | Pass condition | Result and evidence | Still open |
|---|---|---|---|
| Double approval | Exactly one task | **Passed locally.** Database test (second approval returns the same task), browser double click, and two sessions approving one item at the same moment: one task, the second told it was already approved | Not repeated on the live site |
| Split | Two child items can each create one task | **Passed locally.** Database test: both parts approved, parent cannot be approved, repeating the split adds nothing | Not repeated on the live site |
| Re-extraction | Reviewed work remains; likely duplicates flagged | **Passed locally.** Database test | Duplicates are flagged only when the quote is exactly the same. A reworded or shorter quote of the same commitment is not flagged |
| False quote | Approval stopped until real source selected | **Passed locally.** Database tests refuse an invented quote, including an invented replacement; browser refuses invented manual text | None known |
| Missing details | Nothing invented; gaps visible | **Partly met.** The app leaves missing values empty and needs a confirmation to approve them. In scored live AI runs, the final replay saved no wrong owner, but there were date errors and one invented field value | The AI can still pick wrong values. See `evaluation/RESULTS.md`. Human review is required |
| Member access | Direct requests cannot read others' work or change restricted fields | **Passed locally** (database access tests and browser). **Live, read-only:** all 12 tables have row-level security; signed-in and anonymous roles have no direct write grants; anonymous users can run no app function; acting as the member, direct reads of meetings, tasks, items, follow-ups, reminders, history and AI runs returned 0 rows, and `my_tasks()` returned 1. The developer reported that the four staff pages and the export were refused on the live site | Writes were not attempted on the live database. No request was sent through the live data API with a member's own token |
| AI failure | Notes remain; manual path works | **Passed locally.** With the pretend AI failing: notes and suggestions unchanged, failed run recorded, item added by hand and approved with empty owner and date | AI failure was not forced on the live site |
| Daily job | A rerun creates no duplicate reminders | **Passed locally**, including two runs at the same moment. **Live:** manual reruns added 0. **Live schedule:** the first scheduled run, 29 November at 8:00 AM India time, succeeded (read-only check of the app's and the scheduler's records): 1 reminder added, 1 marked out of date, 8 open, no duplicate reminders | One scheduled run has been observed. A live scheduled rerun on the same day was not forced |
| Dates and dashboard | All views match the plan's rules | **Passed locally.** Unit tests for date rules; browser counts compared with the database. **Live:** founder Overview counts matched the database on 28 November | Live check covered one day's data |
| Fresh visitor | Start here path works on the live site | **Passed on 2 December 2026.** The live demo was reset after a saved copy (a JSON export and a copy inside the database). The developer then followed Start here as the coordinator and the member. Reminders: first Run now added 5, second added 0. Extraction saved 9 suggestions and created no task. Approving the venue item created 1 task and 1 outside follow-up (tasks 11, open follow-ups 3). The member's task moved to In progress. Each stage was checked read-only against the database | One walk-through by the developer. The founder Overview counts and the member's refused pages were reported as matching, not screen-captured. The reset ran several times on Supabase that day, including the final reset before submission; the restore script has still not been run there. The AI's suggestions differ between runs |

## Other checks

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 103 passed in 7 files, on a fresh clone |
| Lint, type check, production build | Passed on a fresh clone |
| Install and dependency audit | Installed; `npm audit` reported 0 vulnerabilities |
| Setup from the README on an empty local database | Migrations, people, demo account linking and reset ran without errors; 12 of 12 tables had row-level security. A new hosted Supabase project and Netlify site were **not** created from scratch for this check |
| Reset and restore script tests | 108 checks passed locally. **On Supabase, the reset script has been run several times (2 December 2026) and worked; the restore script has not been run there** |
| Browser tests (local) | Review 31, tracker 39, Overview 31, reminders 29, reset screens 6, discussion points and edited notes 18: all passed. The browser test harness is not in the repository |
| Secret scan | No key, token or database password found in tracked files or Git history by pattern search. The AI key is read only in server code and was not found in the browser files |
| Supabase security advisor | Warns that signed-in users can run 20 functions with elevated rights (intended; each checks its caller) and that leaked password protection is off. It was not turned on; demo passwords should be long and unique |

## Not tested

- The discussion-point draft with the real AI service, and its quality.
- Browsers other than Chrome in automated tests. The developer viewed the live site in Safari.
- Screen readers and a full accessibility audit.
- Large data volumes or many users at once.
