"use client";

import { useState } from "react";
import { saveFollowUp, setFollowUpStatus } from "@/app/(app)/tasks/actions";
import { Outcome, useTaskAction, type TaskAction } from "@/components/tasks/use-task-action";
import { formatDate } from "@/lib/dates";
import type { FollowUp } from "@/lib/tasks/rules";
import type { PanelPerson } from "./task-form";

function FollowUpForm({ taskId, followUp, people, action: { act, pending }, onDone }: {
  taskId: string; followUp: FollowUp | null; people: PanelPerson[]; action: TaskAction; onDone: () => void;
}) {
  const [values, setValues] = useState({
    stakeholder_id: followUp?.stakeholder_id ?? "", assigned_to: followUp?.assigned_to ?? "",
    due_date: followUp?.due_date ?? "", description: followUp?.description ?? "",
  });
  const set = (change: Partial<typeof values>) => setValues({ ...values, ...change });
  const id = followUp?.id ?? "new";
  return (
    <form className="mt-2 grid gap-3 rounded-md bg-side p-4 sm:grid-cols-2" aria-label={followUp ? "Edit follow-up" : "New follow-up"}
      onSubmit={(e) => { e.preventDefault(); act(() => saveFollowUp(taskId, followUp?.id ?? null, values), onDone); }}>
      <div>
        <label className="label" htmlFor={`fu-who-${id}`}>Outside contact</label>
        <select id={`fu-who-${id}`} className="field" value={values.stakeholder_id} onChange={(e) => set({ stakeholder_id: e.target.value })}>
          <option value="">Choose</option>
          {people.filter((p) => p.external && p.active).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.affiliation})</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`fu-by-${id}`}>Who follows up</label>
        <select id={`fu-by-${id}`} className="field" value={values.assigned_to} onChange={(e) => set({ assigned_to: e.target.value })}>
          <option value="">Unassigned</option>
          {people.filter((p) => !p.external && p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`fu-date-${id}`}>Follow-up date (optional)</label>
        <input id={`fu-date-${id}`} type="date" className="field" value={values.due_date} onChange={(e) => set({ due_date: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`fu-text-${id}`}>What to follow up, and when it applies</label>
        <textarea id={`fu-text-${id}`} className="field" rows={2} maxLength={600} value={values.description} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary btn-small" disabled={pending || !values.stakeholder_id || !values.description.trim()}>Save follow-up</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={onDone}>Cancel editing</button>
      </div>
    </form>
  );
}

export function FollowUps({ taskId, taskOpen, followUps, people }: { taskId: string; taskOpen: boolean; followUps: FollowUp[]; people: PanelPerson[] }) {
  const action = useTaskAction();
  const [editing, setEditing] = useState("");
  const [note, setNote] = useState("");
  const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
  return (
    <section aria-labelledby="follow-heading" className="mt-7 border-t border-line pt-5">
      <h3 id="follow-heading" className="text-[17px] font-bold">Follow-ups</h3>
      {followUps.length === 0 && <p className="mt-1 text-[15px] text-muted">None.</p>}
      <ul>
        {followUps.map((f) => (
          <li key={f.id} className="border-b border-line py-3">
            <p className="font-semibold">{name(f.stakeholder_id)}{f.status !== "open" && `, ${f.status}`}</p>
            <p className="break-words text-[15px]">{f.description}</p>
            <p className="text-sm text-muted">
              {f.due_date ? `On ${formatDate(f.due_date)}` : "No date"}, {name(f.assigned_to) ? `${name(f.assigned_to)} follows up` : "nobody assigned to follow up"}
              {f.outcome_note ? `. ${f.outcome_note}` : ""}
            </p>
            {editing === f.id ? (
              <FollowUpForm taskId={taskId} followUp={f} people={people} action={action} onDone={() => setEditing("")} />
            ) : editing === `close-${f.id}` ? (
              <div className="mt-2 rounded-md bg-side p-4">
                <label className="label" htmlFor={`fu-note-${f.id}`}>What happened? (optional)</label>
                <input id={`fu-note-${f.id}`} className="field" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary btn-small" disabled={action.pending}
                    onClick={() => action.act(() => setFollowUpStatus(f.id, { status: "done", note }), () => setEditing(""))}>Mark as done</button>
                  <button type="button" className="btn btn-quiet btn-small" disabled={action.pending}
                    onClick={() => action.act(() => setFollowUpStatus(f.id, { status: "cancelled", note }), () => setEditing(""))}>Not needed any more</button>
                  <button type="button" className="btn btn-quiet btn-small" onClick={() => setEditing("")}>Keep open</button>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {f.status === "open" ? (
                  <>
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => setEditing(f.id)}>Edit follow-up</button>
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => { setEditing(`close-${f.id}`); setNote(""); }}>Close follow-up</button>
                  </>
                ) : (
                  <button type="button" className="btn btn-quiet btn-small" disabled={action.pending}
                    onClick={() => action.act(() => setFollowUpStatus(f.id, { status: "open", note: "" }))}>Reopen follow-up</button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {taskOpen && (editing === "new"
        ? <FollowUpForm taskId={taskId} followUp={null} people={people} action={action} onDone={() => setEditing("")} />
        : <button type="button" className="btn btn-quiet btn-small mt-3" onClick={() => setEditing("new")}>Add a follow-up</button>)}
      <Outcome result={action.result} />
    </section>
  );
}
