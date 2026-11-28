# Extraction evaluation

Scored by the rules in `samples/EXPECTED-RESULTS.md`, baseline **v1.0**. Every successful run is kept and scored. These samples were seen while building, so this is **not an independent test** and does not show accuracy on real notes.

## All attempts

All on 28 Nov 2026, meeting 1, prompt `extract-v1`.

| Attempt | Time (IST) | Model | Result |
|---|---|---|---|
| 1 | 18:12 | `gemini-3.8-flash` | HTTP 400: reply schema too complex. App fault, fixed before attempt 2. |
| 2 | 18:18 | `gemini-3.8-flash` | HTTP 503: model busy. No reply. |
| 3 | 18:23 | `gemini-3.5-flash-lite` | Succeeded. Scored as run 1 below. |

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

Meetings 2 and 3 have **not been run yet**.
