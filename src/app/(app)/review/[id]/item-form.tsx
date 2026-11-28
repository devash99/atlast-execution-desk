"use client";

import { useState } from "react";
import { formatDate } from "@/lib/dates";
import { FLAG_LABEL, TYPE_LABEL } from "@/lib/extraction/labels";
import {
  approvalPayload, CONFIRM_LABEL, describesFollowUp, editPayload, neededConfirmations,
  type Draft, type ItemType, type Person, type ReviewItem,
} from "@/lib/review/rules";
import { approveItem, saveItem, setItemStatus, splitItem, type Result } from "../actions";
import type { ActiveDecision, WaitableTask } from "./workspace";

type Props = {
  waitingActions: { id: string; description: string }[]; onOpen: (id: string) => void;
  meetingId: string; item: ReviewItem; people: Person[]; tasks: WaitableTask[]; decisions: ActiveDecision[];
  draft: Draft; selection: string; pending: boolean;
  onChange: (draft: Draft) => void; act: (work: () => Promise<Result>, after?: "next" | "stay") => void;
};
type Mode = "none" | "clarify" | "reject" | "split";

function PersonOptions({ people }: { people: Person[] }) {
  return (
    <>
      <optgroup label="Our team">{people.filter((p) => !p.external).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
      <optgroup label="Outside contacts">{people.filter((p) => p.external).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.affiliation})</option>)}</optgroup>
    </>
  );
}

export function ItemForm({ waitingActions, onOpen, meetingId, item, people, tasks, decisions, draft, selection, pending, onChange, act }: Props) {
  const [mode, setMode] = useState<Mode>("none");
  const [note, setNote] = useState("");
  const [rewording, setRewording] = useState(false);
  // opens by itself when the notes suggest a dependency, or when something is already chosen
  const [waitsOpen, setWaitsOpen] = useState(Boolean(item.dependency_text) || draft.depends_on.length > 0 || draft.external_dependency !== "");
  const [parts, setParts] = useState([{ description: "", owner_person_id: "" }, { description: "", owner_person_id: "" }]);
  const set = (change: Partial<Draft>) => onChange({ ...draft, ...change });
  const field = (name: string) => `${name}-${item.id}`;
  const isAction = draft.item_type === "action";
  const isDecision = draft.item_type === "decision";
  const needed = neededConfirmations(draft, item, people);
  const missing = needed.filter((c) => !draft.confirmed.includes(c));
  const unclear = item.review_status === "needs_clarification";
  // these are shown by the fields and confirmations themselves
  const warnings = item.flags.filter((f) => !["missing_owner", "missing_deadline", "date_derived", "quote_not_found"].includes(f));
  const founderHint = item.flags.some((f) => f.startsWith("founder_"));
  const approveLabel = isAction ? "Approve and create task" : isDecision ? "Approve decision" : "Acknowledge";
  const setStatus = (status: string) => act(() => setItemStatus(meetingId, item.id, { status, note }), status === "pending_review" ? "stay" : "next");

  return (
    <div>
    <div className="space-y-5 px-5 py-5 sm:px-6">
      {item.evidence_verified ? (
        <figure className="border-l-[3px] border-mark-line pl-4">
          <figcaption className="text-sm text-muted">From the notes</figcaption>
          <blockquote className="mt-1 leading-7"><mark className="bg-mark px-1 text-ink">{item.source_evidence}</mark></blockquote>
        </figure>
      ) : (
        <div className="space-y-3">
          <div className="notice-error">The AI&apos;s quote isn&apos;t in the notes, so this can&apos;t be approved yet. It returned: &quot;{item.source_evidence}&quot;</div>
          <div>
            <label className="label" htmlFor={field("quote")}>Real supporting text from the notes</label>
            <textarea id={field("quote")} className="field" rows={3} value={draft.quote} onChange={(e) => set({ quote: e.target.value })} />
            <button type="button" className="btn btn-quiet mt-2" disabled={!selection} onClick={() => set({ quote: selection })}>Use selected text</button>
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {warnings.map((f) => <li key={f} className="rounded-md border border-line bg-side px-2.5 py-1 text-sm">{FLAG_LABEL[f] ?? f}</li>)}
        </ul>
      )}
      {unclear && <p className="rounded-md bg-side px-4 py-3 text-[15px]"><strong>To clarify:</strong> {item.review_note}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        {!rewording && (
          <button type="button" className="link min-h-9 cursor-pointer justify-self-start text-[15px] sm:col-span-2" onClick={() => setRewording(true)}>Edit wording</button>
        )}
        {rewording && (
          <div className="sm:col-span-2">
            <label className="label" htmlFor={field("description")}>Description</label>
            <textarea id={field("description")} className="field" rows={2} maxLength={500} autoFocus value={draft.description} onChange={(e) => set({ description: e.target.value })} />
          </div>
        )}
        <div>
          <label className="label" htmlFor={field("type")}>Type</label>
          <select id={field("type")} className="field" value={draft.item_type} onChange={(e) => set({ item_type: e.target.value as ItemType })}>
            {Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        {(isAction || isDecision) && (
          <div>
            <label className="label" htmlFor={field("owner")}>{isAction ? "Owner" : "Decided by"}</label>
            <select id={field("owner")} className="field" value={draft.owner_person_id} onChange={(e) => set({ owner_person_id: e.target.value })}>
              <option value="">Not chosen</option>
              <PersonOptions people={people} />
            </select>
            {item.owner_text && <p className="mt-1 text-sm text-muted">Notes say &quot;{item.owner_text}&quot;</p>}
          </div>
        )}
        {isAction && (
          <>
            <div>
              <label className="label" htmlFor={field("due")}>Due date</label>
              <input id={field("due")} type="date" className="field" value={draft.due_date}
                onChange={(e) => set({ due_date: e.target.value, confirmed: draft.confirmed.filter((c) => c !== "derived_date") })} />
              <p className="mt-1 text-sm text-muted">
                {item.deadline_text ? <>Notes say &quot;{item.deadline_text}&quot;</> : "No deadline wording found"}
              </p>
            </div>
            <div>
              <label className="label" htmlFor={field("priority")}>Priority</label>
              <select id={field("priority")} className="field" value={draft.priority} onChange={(e) => set({ priority: e.target.value })}>
                <option value="">Not set</option><option>High</option><option>Medium</option><option>Low</option>
              </select>
            </div>
          </>
        )}
      </div>

      {isDecision && (
        <div>
          <label className="label" htmlFor={field("supersedes")}>Replaces an earlier decision</label>
          <select id={field("supersedes")} className="field" value={draft.supersedes_decision_id} onChange={(e) => set({ supersedes_decision_id: e.target.value })}>
            <option value="">No</option>
            {decisions.map((d) => <option key={d.id} value={d.id}>{d.description} ({formatDate(d.date)})</option>)}
          </select>
          <p className="mt-1 text-sm text-muted">The earlier decision is kept and marked as replaced. Check any tasks that relied on it.</p>
        </div>
      )}

      {isAction && (
        <>
          <details className="border-t border-line pt-3" open={waitsOpen} onToggle={(e) => setWaitsOpen(e.currentTarget.open)}>
            <summary className="min-h-9 cursor-pointer py-1 text-[15px] font-bold">
              Waits for{draft.depends_on.length > 0 && ` (${draft.depends_on.length} chosen)`}
            </summary>
            <div className="mt-2 space-y-3">
            {item.dependency_text && (
              <div className="rounded-md bg-mark px-4 py-3 text-[15px] text-ink">
                <p><strong>This may wait on something.</strong> AI summary: {item.dependency_text}</p>
                {waitingActions.length > 0 && (
                  <>
                    <p className="mt-2">Only approved tasks can be ticked below. If the one it needs is still waiting, approve it first:</p>
                    <ul className="mt-1">
                      {waitingActions.map((other) => (
                        <li key={other.id}><button type="button" className="link min-h-9 cursor-pointer text-left" onClick={() => onOpen(other.id)}>{other.description}</button></li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
            {tasks.length === 0
              ? <p className="text-sm text-muted">No unfinished tasks to choose yet.{!item.dependency_text && " If this waits for another item here, approve that one first."}</p>
              : (
                <div role="group" aria-label="Tasks this waits for" className="max-h-44 space-y-1 overflow-y-auto">
                  {tasks.map((t) => (
                    <label key={t.id} className="flex min-h-9 items-start gap-3 text-[15px]">
                      <input type="checkbox" className="check mt-0.5" checked={draft.depends_on.includes(t.id)}
                        onChange={(e) => set({ depends_on: e.target.checked ? [...draft.depends_on, t.id] : draft.depends_on.filter((id) => id !== t.id) })} />
                      <span>{t.title} <span className="text-muted">({t.owner ?? "no owner"})</span></span>
                    </label>
                  ))}
                </div>
              )}
            <div>
              <label className="label" htmlFor={field("external-dependency")}>Something that isn&apos;t a task here (optional)</label>
              <input id={field("external-dependency")} className="field" maxLength={600} value={draft.external_dependency} onChange={(e) => set({ external_dependency: e.target.value })} />
            </div>
            </div>
          </details>

          <div className="space-y-3 border-t border-line pt-3">
            <label className="flex min-h-9 items-center gap-3 text-[15px] font-bold">
              <input type="checkbox" className="check" checked={draft.follow_up_on} onChange={(e) => set({ follow_up_on: e.target.checked })} />
              Add a follow-up with an outside contact
            </label>
            {draft.follow_up_on && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={field("stakeholder")}>Outside contact</label>
                  <select id={field("stakeholder")} className="field" value={draft.stakeholder_id} onChange={(e) => set({ stakeholder_id: e.target.value })}>
                    <option value="">Choose</option>
                    {people.filter((p) => p.external).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.affiliation})</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={field("chaser")}>Who follows up</label>
                  <select id={field("chaser")} className="field" value={draft.assigned_to} onChange={(e) => set({ assigned_to: e.target.value })}>
                    <option value="">Unassigned</option>
                    {people.filter((p) => !p.external).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={field("follow-date")}>Follow-up date (optional)</label>
                  <input id={field("follow-date")} type="date" className="field" value={draft.follow_up_date} onChange={(e) => set({ follow_up_date: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor={field("follow-text")}>What to follow up, and when it applies</label>
                  <textarea id={field("follow-text")} className="field" rows={2} maxLength={600} value={draft.follow_up_description} onChange={(e) => set({ follow_up_description: e.target.value })} />
                  {item.follow_up_text && (
                    <p className="mt-1 text-sm text-muted">
                      {describesFollowUp(item.follow_up_text, people)
                        ? "Started from the AI's summary. Check it against the notes."
                        : `The AI only gave "${item.follow_up_text}". Write what needs following up.`}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-line pt-3">
            <label className="flex min-h-9 items-center gap-3 text-[15px] font-bold">
              <input type="checkbox" className="check" checked={draft.attention_on} onChange={(e) => set({ attention_on: e.target.checked })} />
              Needs the founder
            </label>
            {founderHint && !draft.attention_on && <p className="text-sm text-muted">The AI thinks this may need the founder. You decide.</p>}
            {draft.attention_on && (
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <div>
                  <label className="label" htmlFor={field("attention-type")}>Kind</label>
                  <select id={field("attention-type")} className="field" value={draft.attention_type} onChange={(e) => set({ attention_type: e.target.value as Draft["attention_type"] })}>
                    <option value="approval">Approval</option><option value="decision">Decision</option><option value="action">Action</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={field("attention-reason")}>What is needed</label>
                  <input id={field("attention-reason")} className="field" maxLength={600} value={draft.attention_reason} onChange={(e) => set({ attention_reason: e.target.value })} />
                </div>
              </div>
            )}
          </div>
        </>
      )}

    </div>

    <div className="space-y-4 rounded-b-[8px] border-t border-line bg-side px-5 py-5 sm:px-6">
      {!unclear && needed.length > 0 && (
        <fieldset>
          <legend className="text-[15px] font-bold">Confirm before approving</legend>
          {needed.map((c) => (
            <label key={c} className="mt-1 flex min-h-9 items-center gap-3 text-[15px]">
              <input type="checkbox" className="check" checked={draft.confirmed.includes(c)}
                onChange={(e) => set({ confirmed: e.target.checked ? [...draft.confirmed, c] : draft.confirmed.filter((x) => x !== c) })} />
              {CONFIRM_LABEL[c]}
            </label>
          ))}
        </fieldset>
      )}

      {!unclear && !isAction && (
        <p className="text-[15px] text-body">
          {isDecision ? "This records a decision. It doesn't create a task." : "Acknowledging closes this item for good, with no task."}
          {" "}Not sure yet? Choose &quot;Needs clarification&quot;.
        </p>
      )}
      {!unclear && missing.length > 0 && <p id={field("why")} className="text-sm text-body">To approve, tick each confirmation above or fill in the missing detail.</p>}
      <div className="flex flex-wrap gap-3">
        {unclear
          ? <button type="button" className="btn btn-primary grow" disabled={pending} onClick={() => setStatus("pending_review")}>Clarified, return to review</button>
          : <button type="button" className="btn btn-primary grow" disabled={pending || missing.length > 0 || (!item.evidence_verified && !draft.quote.trim())}
              aria-describedby={missing.length > 0 ? field("why") : undefined}
              onClick={() => act(() => approveItem(meetingId, item.id, approvalPayload(draft, item, people)))}>
              {pending ? "Saving..." : approveLabel}
            </button>}
        <button type="button" className="btn btn-quiet" disabled={pending} onClick={() => act(() => saveItem(meetingId, item.id, editPayload(draft)), "stay")}>Save changes</button>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {!unclear && <button type="button" className="btn btn-quiet btn-small" aria-expanded={mode === "clarify"} onClick={() => { setMode(mode === "clarify" ? "none" : "clarify"); setNote(""); }}>Needs clarification</button>}
        {!unclear && <button type="button" className="btn btn-quiet btn-small" aria-expanded={mode === "split"} onClick={() => setMode(mode === "split" ? "none" : "split")}>Split</button>}
        <button type="button" className="btn btn-quiet btn-small" aria-expanded={mode === "reject"} onClick={() => { setMode(mode === "reject" ? "none" : "reject"); setNote(""); }}>Reject</button>
      </div>

      {(mode === "clarify" || mode === "reject") && (
        <div className="space-y-3 border-t border-line pt-4">
          <label className="label" htmlFor={field("note")}>{mode === "clarify" ? "What needs to be clarified?" : "Reason for rejecting (optional)"}</label>
          <input id={field("note")} className="field" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="btn btn-primary" disabled={pending || (mode === "clarify" && !note.trim())}
            onClick={() => setStatus(mode === "clarify" ? "needs_clarification" : "rejected")}>
            {mode === "clarify" ? "Mark as needing clarification" : "Reject item"}
          </button>
        </div>
      )}

      {mode === "split" && (
        <div className="space-y-4 border-t border-line pt-4">
          <p className="text-[15px] text-body">Each part keeps the same source, date and priority, and is reviewed on its own. Save any other changes before splitting.</p>
          {parts.map((part, index) => (
            <div key={index} className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <div>
                <label className="label" htmlFor={field(`part-${index}`)}>Part {index + 1}</label>
                <input id={field(`part-${index}`)} className="field" maxLength={500} value={part.description}
                  onChange={(e) => setParts(parts.map((p, n) => (n === index ? { ...p, description: e.target.value } : p)))} />
              </div>
              {(isAction || isDecision) && (
                <div>
                  <label className="label" htmlFor={field(`part-owner-${index}`)}>Owner of part {index + 1}</label>
                  <select id={field(`part-owner-${index}`)} className="field" value={part.owner_person_id}
                    onChange={(e) => setParts(parts.map((p, n) => (n === index ? { ...p, owner_person_id: e.target.value } : p)))}>
                    <option value="">Not chosen</option><PersonOptions people={people} />
                  </select>
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" disabled={pending || parts.some((p) => !p.description.trim())}
              onClick={() => act(() => splitItem(meetingId, item.id, parts.map((p) => ({ description: p.description, owner_person_id: p.owner_person_id || null }))))}>
              Split into {parts.length} items
            </button>
            {parts.length < 6 && <button type="button" className="btn btn-quiet" onClick={() => setParts([...parts, { description: "", owner_person_id: "" }])}>Add another part</button>}
          </div>
        </div>
      )}
    </div>
    </div>
  );
}
