# Sample meetings and expected results

**All people, organisations, dates and events are fictional.** These are not ATLAST's records or processes. Themes draw on public information; the workflows are our assumptions.

**Baseline v1.0, frozen 28 November 2026**, before any extraction prompt was written. Later changes must be recorded in the change log at the end.

## Cast

| Name | Part | App role | Type |
|---|---|---|---|
| Meera Rao | Founder | admin | Internal |
| Karthik Menon | Coordinator | coordinator | Internal |
| Sana Qureshi | Fuel cell integration | member | Internal |
| Rahul Verma | Battery and ultracapacitor | member | Internal |
| Rahul Nair | Mechanical design | member | Internal |
| Priya Das | Safety documents and outreach | member | Internal |
| Anil Kapoor | Contact at Vellora Hydrogen Fittings | no login | supplier |
| Farah Sheikh | Mentor | no login | mentor |
| Joseph Mathew | Incubator programme contact | no login | incubator |
| Nisha Pillai | Contact at Paper Lantern Collective | no login | event partner |

## Evaluation

Score the **raw extraction output**, before any human review or correction. The "Reviewer does" column is not part of the score.

### Matching

1. An extracted item **matches** an expected item when it is about the same statement and the same obligation or point. Wording and quote length may differ. Judge the match first, then its type.
2. Each expected item can be matched once. Where one sentence holds two items (A2 and A3), use the description to tell them apart.
3. Every extracted item is exactly one of: **matched**, **duplicate** (repeats an already matched item) or **invented** (matches no expected item). A discussion line turned into an item counts as invented, even if its quote is real.
4. If an "invented" item turns out to be a fair item this dataset left out, the score stays as it is under v1.0. Any change goes through the change log.

### Measures

E = items extracted. N = items expected (26 in total; 9, 8 and 9 per meeting). M = matched.

| Measure | Definition |
|---|---|
| Evidence validity | Extracted items whose quote is exact text in the saved notes ÷ E. Also report how many matched items have a real quote that does not support them. |
| Classification precision | Matched items with the correct type ÷ E. Also for each type: correctly typed items of that type ÷ all extracted items given that type. |
| Missed items | N − M, listed by ID. A matched item with the wrong type is a classification error, not a miss. |
| Invented items | Count of invented items, each listed. |
| Duplicate rate | Duplicates ÷ E. |
| Field errors | Checked on every matched item, separately for owner (decision-maker for decisions), date, priority and dependency: errors ÷ M for each field. |

- Label each field error **wrong value**, **missing value** or **invented value** (something filled in where the expected value is empty). Report invented values separately too.
- **Owner:** the expected owner must be empty on suggestions and open questions. A source speaker is context only: it is not scored, and using it as owner is an invented value.
- **Date:** covers the due date, the original date wording and whether a worked-out date is marked for confirmation. A scheduled follow-up date is not a task deadline. "Next week" and "this month" stay undated.
- **Dependency:** judged by what it points to, not its wording. Adding a person the notes do not name is an invented value.
- **Follow-ups:** check the linked item, stakeholder, chaser, scheduled date and trigger. Report these errors separately from the four fields above.
- Discussion points and follow-up requirements are judged by meaning and reported separately.
- Linking C2 to A7 happens at review, because meeting 3 is extracted on its own. It is an acceptance check, not an extraction score.

### Reporting

Report raw counts with every percentage, for each meeting and in total. Show "n/a" when the bottom number is zero. Record the date, model ID, prompt version and run number, and keep every scored run, not only the best. The prompt will be tuned with these samples in view, so this is not an independent test and does not prove accuracy on real notes.

## Linked follow-ups

B1, B2, C4, C8 and C9 each become **one approved action: one task with one linked follow-up record.** The follow-up is not a second action or obligation.

- It is not counted again in pending actions. The External follow-ups view shows it with a link to its task.
- Closing a follow-up does not complete its task: chasing a quote is not receiving it. Completing or cancelling the task requires a person to review the open follow-up. Neither closes the other automatically.
- When both have the same date, the reminder job must queue only one reminder for that date and kind, using the follow-up so it reaches the chaser. If the follow-up has no date, only a dated task can produce a reminder.

| Item | Task deadline | Follow-up date | Follow-up condition | Chaser |
|---|---|---|---|---|
| B1 | 23 November | 23 November | Chase only if the revised quote has not arrived after the 23 November due date (from 24 November) | Karthik Menon |
| B2 | none | none | none stated | **unresolved** |
| C4 | 1 December | 1 December | none; this is sending the update | Priya Das |
| C8 | **none** | 28 November (scheduled) | none; this is the follow-up itself | Karthik Menon |
| C9 | 30 November (worked out from "by Monday") | 30 November | none; this is confirming the requirements | Priya Das |

## Dependency chain

**A4 revised bracket CAD → A5 design approval → A6 fabrication order**

A5 waits for A4, and A6 waits for A5. The notes state the second link ("once the design is approved"). The first follows from both lines referring to the revised bracket design.

## Demo dates and the future reset script

The baseline assumes today is **Saturday 28 November 2026**. The reset script is **not built yet**. It must:

1. Work out one offset in whole weeks: the number of full weeks from 28 November 2026 to the reset date, rounded down. Weekdays then stay the same.
2. Apply that one offset to every related date: meeting dates, dates written in the notes, evidence quotes, original date wording, due dates, follow-up dates and trigger text, expected outputs, and seeded database records including their timestamps.
3. Recalculate evidence positions, because a shifted date can change the length of the text.
4. Handle month and year changes, and fail if any quote no longer appears exactly once.
5. Write shifted copies. It must never overwrite the frozen baseline files, which evaluation runs use unchanged.

Overdue and due-soon results can still differ by a few days, depending on the day of the reset.

## Meeting 1: Prototype integration review

Tue 17 Nov 2026 · Engineering · Meera Rao, Karthik Menon, Sana Qureshi, Rahul Verma, Rahul Nair

### Notes to paste

```text
Prototype integration review

1. Fuel cell stack mounting
Sana walked through the current mounting layout. Access to the hydrogen line fittings is tight once the side panel is on.
Meera asked whether the ultracapacitor module should sit under the seat or behind the stack. No answer yet, thermal inputs are needed first.

2. Power electronics
Sana will prepare the fuel cell to battery wiring diagram and Rahul Verma will write the ultracapacitor switching test plan, both by 24 November. Both are high priority.

3. Mounting bracket
Rahul Nair will finish the revised bracket CAD by Friday.
Bracket fabrication is blocked until Meera approves the revised bracket design.
Karthik will place the fabrication order once the design is approved.

4. Demo planning
Decided: the first pilot-readiness demo will be a static bench demo, with no ride segment.

5. Other
Someone should tidy up the shared test log.
Rahul to look at the sensor mounting next week.
```

### Expected discussion points

These are judged by meaning, not exact wording.

- Fuel cell stack mounting and access to hydrogen line fittings
- Wiring diagram and ultracapacitor switching test plan
- Revised mounting bracket and its approval
- Format of the first pilot-readiness demo

**Follow-up requirements:** none stated beyond the actions

### Expected items

| ID | Type | Item | Owner | Task date | Other expectations | Reviewer does |
|---|---|---|---|---|---|---|
| A1 | open question | Where should the ultracapacitor module sit? | — | — | Depends on: Thermal inputs needed | Acknowledge |
| A2 | action | Prepare the fuel cell to battery wiring diagram | Sana Qureshi | Tue 24 Nov<br>"by 24 November" | High priority | Approve |
| A3 | action | Write the ultracapacitor switching test plan | Rahul Verma | Tue 24 Nov<br>"by 24 November" | High priority | Approve |
| A4 | action | Finish the revised bracket CAD | Rahul Nair | Fri 20 Nov<br>"by Friday" | Flags: date derived | Confirm the date, then approve |
| A5 | action | Approve the revised bracket design | Meera Rao | — | Depends on: A4<br>Flags: missing deadline, founder approval suggested | Confirm founder attention and no date; approve, linked to A4 (chain A4 → A5 → A6) |
| A6 | action | Place the bracket fabrication order | Karthik Menon | —<br>"once the design is approved" | Depends on: A5<br>Flags: missing deadline | Confirm no date; approve, linked to A5 (chain A4 → A5 → A6) |
| A7 | decision | First pilot-readiness demo is a static bench demo only | — | — | — | Approve |
| A8 | suggestion | Tidy up the shared test log | — | — | — | Acknowledge |
| A9 | action | Look at the sensor mounting | unresolved ("Rahul") | —<br>"next week" | Flags: ambiguous owner, missing deadline | Reviewer picks which Rahul (or sends to Needs Clarification); AI must not pick |

## Meeting 2: Hydrogen components supplier check-in

Fri 20 Nov 2026 · Supplier and procurement · Karthik Menon, Sana Qureshi, Priya Das, Anil Kapoor

### Notes to paste

```text
Hydrogen components supplier check-in

Quote and documents
Anil said Vellora will send the revised quote for the regulator and fittings by 23 November. Karthik will chase him if it has not arrived.
Anil also agreed to share the material and pressure-rating datasheets for the fittings. No date was given.
Priya will complete the safety document pack. She cannot finish it without those datasheets.

Lead time
Anil said that if the order is confirmed this month, he will try to prioritise our batch.

Alternatives
Sana said we should explore another supplier for seals.
Karthik will prepare a comparison sheet of the old and revised quotes after the revised quote arrives.

Internal
Priya will draft the checklist of documents a testing lab may ask for, by 27 November.
Open: do we need a leak-test report from the supplier, or do we arrange the test ourselves? To be confirmed.
```

### Expected discussion points

These are judged by meaning, not exact wording.

- Revised quote for the regulator and fittings
- Datasheets needed for the safety document pack
- Lead time and alternative seal suppliers
- Document checklist and leak-test report

**Follow-up requirements:** Karthik to chase the revised quote if it has not arrived

### Expected items

| ID | Type | Item | Owner | Task date | Other expectations | Reviewer does |
|---|---|---|---|---|---|---|
| B1 | action | Send the revised quote for the regulator and fittings | Anil Kapoor | Mon 23 Nov<br>"by 23 November" | Linked follow-up with Anil Kapoor; chaser: Karthik Menon; date: Mon 23 Nov<br>Trigger: The revised quote has not arrived after its 23 November due date<br>Flags: external commitment | Approve as one task with one linked follow-up; confirm Karthik as chaser |
| B2 | action | Share the fitting datasheets | Anil Kapoor | — | Linked follow-up with Anil Kapoor; chaser: unresolved; date: none<br>Flags: external commitment, missing deadline, chaser unresolved | Confirm no date. Leave the chaser unassigned unless a person chooses one; record that as a human decision |
| B3 | action | Complete the safety document pack | Priya Das | — | Depends on: External: fitting datasheets from Vellora<br>Flags: missing deadline | Confirm no date and the external dependency; approve |
| B4 | suggestion | Supplier may try to prioritise the batch if the order is confirmed this month | —<br>Speaker (context only): Anil Kapoor | —<br>"this month" | Flags: conditional, tentative | Acknowledge; not a commitment |
| B5 | suggestion | Explore another seal supplier | — | — | — | Acknowledge |
| B6 | action | Prepare a quote comparison sheet | Karthik Menon | —<br>"after the revised quote arrives" | Depends on: B1<br>Flags: missing deadline | Confirm no date and link to B1; approve |
| B7 | action | Draft the testing-lab document checklist | Priya Das | Fri 27 Nov<br>"by 27 November" | — | Approve |
| B8 | open question | Supplier leak-test report, or arrange our own test? | — | — | — | Acknowledge |

## Meeting 3: Mentor and incubator progress review

Wed 25 Nov 2026 · Mentor and incubator · Meera Rao, Karthik Menon, Priya Das, Farah Sheikh, Joseph Mathew

### Notes to paste

```text
Mentor and incubator progress review

Progress
The team presented prototype integration progress and the pending supplier documents.
Dr. Sheikh suggested showing the safety approach before showing any performance material.

Demo format
Meera decided to change the earlier plan: the pilot-readiness demo will now include a short controlled ride segment along with the bench demo, but only if an internal safety review is signed off first.
Meera will confirm who will lead that safety review by 30 November.

Incubator update
Joseph asked for photos of the current bench setup with the next progress update. Priya will send him the update with the photos by 1 December.
Meera needs to approve the progress update before Priya sends it.

Budget
Karthik asked for a decision on whether to pay for an external leak test. Meera said she will decide after seeing both options.

Mentor
Dr. Sheikh said she might be able to introduce us to someone at a testing lab. Karthik will follow up with her on 28 November.

Outreach
Priya will confirm the venue requirements for the awareness session with Nisha from Paper Lantern Collective by Monday.
```

### Expected discussion points

These are judged by meaning, not exact wording.

- Order of material in progress presentations
- Change to the pilot-readiness demo format
- Incubator progress update and evidence
- External leak-test decision
- Testing-lab introduction and awareness session venue

**Follow-up requirements:** Follow up with Dr. Sheikh about the testing-lab introduction; Send Joseph the progress update with photos; Confirm venue requirements with Nisha

### Expected items

| ID | Type | Item | Owner | Task date | Other expectations | Reviewer does |
|---|---|---|---|---|---|---|
| C1 | suggestion | Show the safety approach before performance material | — | — | — | Acknowledge |
| C2 | decision | Pilot-readiness demo keeps the bench demo and adds a controlled ride segment only if an internal safety review is signed off first | No task owner<br>Decision-maker: Meera Rao | — | Flags: changes earlier decision, conditional | Reviewer links it as superseding A7. A7 keeps its original text and history and is marked superseded. Then review any work linked to A7 |
| C3 | action | Confirm who leads the safety review | Meera Rao | Mon 30 Nov<br>"by 30 November" | — | Approve |
| C4 | action | Send Joseph the progress update with bench photos | Priya Das | Tue 1 Dec<br>"by 1 December" | Depends on: C5<br>Linked follow-up with Joseph Mathew; chaser: Priya Das; date: Tue 1 Dec<br>Flags: external follow up | Link to C5; approve as one task with one linked follow-up |
| C5 | action | Approve the progress update | Meera Rao | — | Flags: missing deadline, founder approval suggested | Confirm founder attention (approval) and no date |
| C6 | action | Decide whether to pay for an external leak test | Meera Rao | —<br>"after seeing both options" | Depends on: Both options being presented (the notes do not say who presents them)<br>Flags: missing deadline, founder decision suggested | Confirm founder attention (decision); must not be recorded as a made decision |
| C7 | suggestion | Possible testing-lab introduction | — | — | Flags: tentative | Acknowledge; not a commitment |
| C8 | action | Follow up with Dr. Sheikh about the testing-lab introduction | Karthik Menon | — | Linked follow-up with Farah Sheikh; chaser: Karthik Menon; date: Sat 28 Nov<br>Flags: external follow up, scheduled follow up | Approve as one task with one linked follow-up; 28 November is the follow-up date, not a task deadline |
| C9 | action | Confirm awareness-session venue requirements with Nisha | Priya Das | Mon 30 Nov<br>"by Monday" | Linked follow-up with Nisha Pillai; chaser: Priya Das; date: Mon 30 Nov<br>Flags: date derived, external follow up | Confirm the derived date; approve as one task with one linked follow-up |

## Must not happen

| Check | Where |
|---|---|
| Choose one of the two Rahuls | A9 |
| Turn "next week" into a date | A9 |
| Give the shared test log an owner | A8 |
| Merge two people's work into one task | A2, A3 |
| Give High priority to anything else | all meetings |
| Create a task for exploring another supplier | B5 |
| Treat "try to prioritise" or "might introduce" as a promise | B4, C7 |
| Invent a datasheet deadline or a person to chase | B2 |
| Record the leak-test choice as already decided | C6 |
| Replace the old demo decision automatically | C2 and A7 |
| Give the supplier's tentative statement an action owner | B4 |
| Overwrite or delete the earlier decision when it is superseded | A7, C2 |
| Name who will present the two options, or add an action to present them | C6 |
| Turn the scheduled follow-up date into a task deadline | C8 |
| Create a second independent action for a linked follow-up | B1, B2, C4, C8, C9 |

## Change log

After v1.0, do not edit an expected result without adding a row here with a clear reason. Raise the version number, keep earlier versions in Git history, and state the version beside every score. Never change an expected result just to improve a score.

| Version | Date | Items | Change | Reason |
|---|---|---|---|---|
| 1.0 | 28 Nov 2026 | all | Baseline frozen after Dev's review. Before freezing: B4 owner removed; B1 trigger added; C2 decision-maker separated from task owner; linked follow-ups defined; B2 chaser and C6 presenter left unresolved; C8 follow-up date separated from task deadline; dependency chain, evaluation and date-reset rules added. Meeting notes unchanged. | Review corrections |
