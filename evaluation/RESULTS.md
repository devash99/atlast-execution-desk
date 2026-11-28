# Extraction evaluation

Scored by the rules in `samples/EXPECTED-RESULTS.md`, baseline **v1.0**. Every successful run is kept and scored. These samples were seen while building, so this is **not an independent test** and does not show accuracy on real notes.

## All attempts

All on 28 Nov 2026. Attempts 1 to 5 used prompt `extract-v1`; 6 to 8 used `extract-v2`.

| Attempt | Time (IST) | Model | Result |
|---|---|---|---|
| 1 | 18:12 | `gemini-3.8-flash` | HTTP 400: reply schema too complex. App fault, fixed before attempt 2. |
| 2 | 18:18 | `gemini-3.8-flash` | HTTP 503: model busy. No reply. |
| 3 | 18:23 | `gemini-3.5-flash-lite` | Meeting 1 succeeded: run 1. |
| 4 | 18:30 | `gemini-3.5-flash-lite` | Meeting 3 succeeded: run 2. |
| 5 | 18:30 | `gemini-3.5-flash-lite` | Meeting 2 succeeded: run 3. |
| 6 | 18:39 | `gemini-3.5-flash-lite` | Meeting 1 succeeded: run 4. |
| 7 | 18:39 | `gemini-3.5-flash-lite` | Meeting 2 succeeded: run 5. |
| 8 | 18:40 | `gemini-3.5-flash-lite` | Meeting 3 succeeded: run 6. |

Attempts 1 to 3 used meeting 1.

## Total for `extract-v1` (runs 1 to 3, one run per meeting)

| Measure | Meeting 1 | Meeting 2 | Meeting 3 | Total |
|---|---|---|---|---|
| Expected / extracted / matched | 9 / 9 / 9 | 8 / 7 / 7 | 9 / 9 / 8 | 26 / 25 / 24 |
| Evidence validity | 9/9 | 7/7 | 9/9 | 25/25 (100%) |
| Classification precision | 9/9 | 7/7 | 7/9 | 23/25 (92%) |
| Missed | none | B4 | C8 | 2 |
| Invented items | 0 | 0 | 0 | 0 |
| Duplicates | 0/9 | 0/7 | 1/9 | 1/25 (4%) |
| Owner errors | 0/9 | 1/7 | 0/8 | 1/24 (4.2%) |
| Date errors | 1/9 | 1/7 | 1/8 | 3/24 (12.5%) |
| Priority errors | 0/9 | 0/7 | 0/8 | 0/24 (0%) |
| Dependency errors | 2/9 | 0/7 | 2/8 | 4/24 (16.7%) |
| Invented field values | 0 | 0 | 1 | 1 |

By type (correct / given that type): action 15/15, suggestion 4/4, decision 2/3, open question 2/3.

Counting exact date wording strictly (run 1 dropped "by" three times), date errors are 6/24 (25%).

No "matched" item had a real quote that failed to support it.

## Run 1: meeting 1 (Prototype integration review)

Reply: `raw/run-01.json` (matches the database copy, MD5 `c29459b37d516564487dc3ac7e1b76ae`). Saved notes match the sample except for the final newline.

Items are scored before any human review. The model is not asked for due dates, so dates are scored on the saved items after the app's fixed checks. Owner, priority and dependency come out the same on the reply and the saved items.

| Measure | Result |
|---|---|
| Expected / extracted / matched | 9 / 9 / 9 |
| Evidence validity | 9/9 (100%). Matched items whose quote does not support them: 0 |
| Classification precision | 9/9 (100%): action 6/6, decision 1/1, suggestion 1/1, open question 1/1 |
| Missed | 0 |
| Invented items | 0 |
| Duplicate rate | 0/9 (0%) |
| Owner errors | 0/9 (0%) |
| Priority errors | 0/9 (0%) |
| Date errors | 1/9 (11.1%): see below |
| Dependency errors | 2/9 (22.2%), both missing values |
| Invented field values | 0 |
| Follow-ups | None expected, none returned |
| Discussion points and follow-up requirements | Not scored: at the time of these runs the app did not extract them. A person typed them in. A separate discussion-point draft was added afterwards and has not been scored. |

Field errors:

| Item | Field | Error | Expected | Got |
|---|---|---|---|---|
| A1 | dependency | missing value | thermal inputs needed | empty |
| A5 | dependency | missing value | waits for A4, the revised CAD | empty |
| A6 | date | missing value | wording "once the design is approved" | empty. No date was created, and the same condition was captured as the dependency. |

**Scoring judgement:** for A2, A3 and A4 the model returned "24 November" and "Friday" without the word "by". The date and meaning are right, so these are not counted. Counting exact wording strictly would give date errors of **4/9 (44.4%)**.

Meeting 1 "must not happen" checks that apply all held: no Rahul was chosen for A9, "next week" stayed undated, the test log got no owner, A2 and A3 stayed separate, and no other item got High priority.

## Run 2: meeting 3 (Mentor and incubator progress review)

Reply: `raw/run-02.json` (MD5 `98b249f94d82a9a4532cc42e82be96df`). Saved notes are byte-identical to the sample. Counts are in the total table above. Action 4/4, suggestion 2/2, decision 1/2, open question 0/1.

| Item | Problem |
|---|---|
| C6 | **Failed "must not happen" check:** the leak-test choice, not yet made, was typed as a decision ("Meera will decide..."). Expected an action. |
| C6 | Returned twice: also as an open question, counted as the duplicate. |
| C6 | Date: missing value, wording "after seeing both options" (captured only as a dependency). |
| C8 | **Missed:** Karthik's follow-up with Dr. Sheikh is not an item. Its text was attached to the tentative suggestion C7. |
| C4 | Dependency: missing value, waits for C5 (the approval). |
| C2 | Dependency: invented value. The safety-review condition is in the notes, but v1.0 expects it as a flag, not a dependency. |

**Matching judgement:** two items cover C6. The one stating Meera's obligation is matched. Matching the open question instead would add an owner error and a dependency error.

Founder flags: the model flagged neither C5 (approval) nor C6 (decision). In run 1 it did flag A5. These flags are not a scored measure, but they matter for "Needs founder".

## Run 3: meeting 2 (Hydrogen components supplier check-in)

Reply: `raw/run-03.json` (MD5 `30e8daaac4a844e8e6256eb3f0566f0a`). Saved notes are byte-identical to the sample. Counts are in the total table above. Action 5/5, suggestion 1/1, open question 1/1.

| Item | Problem |
|---|---|
| B4 | **Missed:** the supplier's tentative "will try to prioritise" statement. |
| B1 | Owner: missing value, expected Anil Kapoor. The quote starts at "Vellora", so no person was given. |
| B6 | Date: missing value, wording "after the revised quote arrives" (the dependency was captured). |

## Follow-ups (reported separately)

Five expected. The model returns follow-ups only as free text.

| Item | Result |
|---|---|
| B1 | Partly right: linked item, chaser Karthik and "if it has not arrived". Stakeholder not named ("him"), no follow-up date. |
| B2 | Missing. Also not flagged as an outside commitment. |
| C4 | Missing. Also not flagged as an outside commitment. |
| C8 | Wrong linked item (C7). Chaser and 28 November are in the text; stakeholder only "her". |
| C9 | No follow-up text. Flagged as an outside commitment. |

Extra: the open question B8 was given the follow-up text "To be confirmed."

## "Must not happen" across all three meetings

One check **failed**: C6 was typed as a decision. No check was broken by guessing an owner, date or priority, merging two people's work, creating a task, or replacing the earlier decision (no tasks or replacements exist yet). Checks about B4 could not be tested fully because B4 was missed.

## Known cause found after scoring

The app sent participant **names only**. The model was not told who the founder is or who is from an outside organisation. This may have contributed to the founder-flag and outside-commitment misses; it has not been tested.

## `extract-v2` (written after runs 1 to 3)

Changes made because of the misses above:

- The app now sends each participant's team role (founder and coordinator marked) or type of outside organisation, not just names. Emails and IDs are not sent.
- A pending approval or decision is an action, and one obligation is one item.
- A team member's follow-up on something that is not already an action is its own action.
- Hedged and outside statements are kept as suggestions.
- Clearer rules for event deadlines, dependencies from nearby lines, outside follow-ups, and who gave an outside promise. Decisions and suggestions get no dependency text.

These rules were written **after seeing the v1 misses on these samples**. A test checks that the instructions copy no four-word run, person name or organisation name from the sample notes, but the rules are still shaped by them. Any v2 gain is not evidence of accuracy on new notes. The expected results are unchanged (v1.0).

## `extract-v2` results (runs 4 to 6, one run per meeting)

Run 4 is meeting 1, run 5 is meeting 2, run 6 is meeting 3. Replies: `raw/run-04.json` to `raw/run-06.json`, each matching the database copy (MD5 `2f10dc74f8f38545663d05181b53ed20`, `dfdd6fcd40ddba5cd70ad93062827932`, `9ed204d40f6f15c88e8f57b9c63abd31`). One run per meeting, so run-to-run variation is not measured: a difference from v1 may not be caused by the new instructions.

| Measure | v1 total | v2 meeting 1 | v2 meeting 2 | v2 meeting 3 | v2 total |
|---|---|---|---|---|---|
| Expected / extracted / matched | 26 / 25 / 24 | 9 / 9 / 9 | 8 / 8 / 7 | 9 / 9 / 9 | 26 / 26 / 25 |
| Evidence validity | 25/25 | 9/9 | 8/8 | 9/9 | 26/26 (100%) |
| Classification precision | 23/25 (92%) | 8/9 | 7/8 | 9/9 | 24/26 (92%) |
| Missed | B4, C8 | none | B4 | none | 1 |
| Invented items | 0 | 0 | 0 | 0 | 0 (see judgement) |
| Duplicates | 1/25 | 0/9 | 1/8 | 0/9 | 1/26 (3.8%) |
| Owner errors, model reply | 1/24 | 0/9 | 0/7 | 0/9 | 0/25 |
| **Owner errors, saved by the app** | 1/24 | 3/9 | 5/7 | 0/9 | **8/25 (32%)** |
| Date errors (strict wording) | 6/24 | 1/9 | 0/7 | 2/9 | 3/25 (12%) |
| Priority errors | 0/24 | 0/9 | 0/7 | 0/9 | 0/25 |
| Dependency errors | 4/24 | 1/9 | 0/7 | 2/9 | 3/25 (12%) |
| Invented field values | 1 | 0 | 0 | 1 | 1 |

By type (correct / given that type): action 17/18, decision 2/2, suggestion 3/3, open question 2/3. Matched items whose real quote does not fully support them: 1 (C6).

v1 date errors were 3/24 when a dropped "by" was not counted. v2 dropped no "by", so v2 is 3/25 either way.

### App fault found by these runs

v2 sends a participant list with full names. The model often returned a full name ("Sana Qureshi") where the notes say only "Sana". The app removed any owner not written in the notes, so it **deleted 8 correct owners on matched items** (and 1 on the duplicate). The v1 runs did not show this.

Fixed in the app after the runs: a listed person's full name is accepted only if their first name is in the supporting quote, and the saved wording is that first name. A shared first name stays unmatched. Replaying the saved v2 replies through the fixed check (no new AI calls) keeps all 9 owners and leaves A9 ambiguous, giving **0/25 saved owner errors**. Replaying the v1 replies gives the same owners as before. This is a replay, not a new run. The database rows from runs 4 to 6 still show the removed owners.

### Item problems

| Item | Problem | Compared with v1 |
|---|---|---|
| A5 | Dependency missing: waits for A4. | same |
| A6 | Date wording missing (captured only as a dependency). | same |
| A8 | Typed as an open question; expected a suggestion. | **worse** |
| B1 | A second action, "Karthik will chase Anil", was returned. **Failed "must not happen" check.** | **worse** |
| B4 | Missed. | same |
| C4 | Dependency missing: waits for C5. | same |
| C6 | Date wording and dependency both missing. | date same, dependency **worse** |
| C6 | The quote and description do not say what is being decided (the leak test). | **worse** |
| C8 | The scheduled follow-up date became the task deadline (invented value). **Failed "must not happen" check.** | new (v1 missed the item) |

In run 6, most descriptions repeat the quote instead of stating the task plainly; C4 ("send him the update") and C8 ("follow up with her") are unclear on their own. Not a scored measure.

**Matching judgement:** the extra chase action is counted as a duplicate of B1 because v1.0 treats the chase as part of B1. Read strictly as matching no expected item, it would be 1 invented item and 0 duplicates.

### Improvements over v1

A1's dependency is now captured. B1 has the right owner in the reply. B6 has its date wording. C2 no longer has an invented dependency. C6 is typed as an action and returned once. C8 is no longer missed. The model suggested founder attention on A5, C5 and C6 (v1: A5 only).

### Follow-ups

| Item | v1 | v2 |
|---|---|---|
| B1 | partly | Partly: stakeholder, chaser and trigger right; follow-up date missing. |
| B2 | missing | Right: stakeholder given, no chaser or date invented. |
| C4 | missing | Partly: stakeholder only. |
| C8 | wrong item | Partly: right item and stakeholder; date put in the deadline. |
| C9 | no text | Partly: stakeholder only. |

### "Must not happen"

**Two checks failed** (v1: one): a second independent action for a linked follow-up (B1), and a follow-up date turned into a task deadline (C8). The v1 failure (C6 typed as a decision) did not recur. No owner, date or priority was made up from nothing.

### Reading of the comparison

v2 matched one more item, made fewer dependency errors, kept "by" in date wording (without counting that, date errors are unchanged at 3) and gave better follow-up text. Type precision did not change, and it failed one more "must not happen" check. It is **not clearly better on every measure**. These remaining errors are the kind human review has to catch, and no suggestion becomes a task without approval.
