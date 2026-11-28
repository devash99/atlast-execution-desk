# Extraction evaluation

Scored by the rules in `samples/EXPECTED-RESULTS.md`, baseline **v1.0**. Every successful run is kept and scored. These samples were seen while building, so this is **not an independent test** and does not show accuracy on real notes.

## All attempts

All on 28 Nov 2026, prompt `extract-v1`.

| Attempt | Time (IST) | Model | Result |
|---|---|---|---|
| 1 | 18:12 | `gemini-3.8-flash` | HTTP 400: reply schema too complex. App fault, fixed before attempt 2. |
| 2 | 18:18 | `gemini-3.8-flash` | HTTP 503: model busy. No reply. |
| 3 | 18:23 | `gemini-3.5-flash-lite` | Meeting 1 succeeded: run 1. |
| 4 | 18:30 | `gemini-3.5-flash-lite` | Meeting 3 succeeded: run 2. |
| 5 | 18:30 | `gemini-3.5-flash-lite` | Meeting 2 succeeded: run 3. |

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
| Discussion points and follow-up requirements | Not scored: the app does not extract them. A person types them in. |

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

## `extract-v2` (written after runs 1 to 3, not yet run live)

Changes made because of the misses above:

- The app now sends each participant's team role (founder and coordinator marked) or type of outside organisation, not just names. Emails and IDs are not sent.
- A pending approval or decision is an action, and one obligation is one item.
- A team member's follow-up on something that is not already an action is its own action.
- Hedged and outside statements are kept as suggestions.
- Clearer rules for event deadlines, dependencies from nearby lines, outside follow-ups, and who gave an outside promise. Decisions and suggestions get no dependency text.

These rules were written **after seeing the v1 misses on these samples**. A test checks that the instructions copy no four-word run, person name or organisation name from the sample notes, but the rules are still shaped by them. Any v2 gain is not evidence of accuracy on new notes. The expected results are unchanged (v1.0).
