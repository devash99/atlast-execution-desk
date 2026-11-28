"use client";

import Link from "next/link";
import { useState } from "react";
import { addDependency, cancelTask, reopenTask, respondAttention, setDependencyResolved } from "@/app/(app)/tasks/actions";
import { AttentionRequest } from "@/components/tasks/attention-request";
import { Chip } from "@/components/tasks/chips";
import { StatusControls } from "@/components/tasks/status-controls";
import { Outcome, useTaskAction, type TaskAction } from "@/components/tasks/use-task-action";
import { formatDate } from "@/lib/dates";
import { isOpen, STATUS_NAME, todayInIndia, type FollowUp, type LinkState, type Task } from "@/lib/tasks/rules";
import { FollowUps } from "./follow-ups";
import { TaskForm, type PanelPerson } from "./task-form";

export type PanelData = {
  task: Task;
  isFounder: boolean;
  people: PanelPerson[];
  chips: { text: string; tone: "plain" | "alert" | "warn" | "good" }[];
  links: { id: string; label: string; taskId: string | null; owner: string | null; state: LinkState }[];
  dependants: { id: string; title: string }[];
  waitable: { id: string; title: string; owner: string | null }[];
  followUps: FollowUp[];
  source: { quote: string | null; meetingId: string; meetingTitle: string; meetingDate: string; approvedBy: string | null } | null;
  history: { id: string; when: string; who: string; lines: string[] }[];
  completedBy: string | null;
  taskQuery: string;
};

const heading = "text-[17px] font-bold";
const section = "mt-7 border-t border-line pt-5";
const LINK_WORDS: Record<LinkState, string> = { waiting: "still waiting", done: "completed", cancelled: "that task was cancelled", resolved: "no longer waiting" };

function Founder({ task, isFounder, action: { act, pending } }: { task: Task; isFounder: boolean; action: TaskAction }) {
  const [response, setResponse] = useState("");
  if (!task.founder_attention) {
    return task.attention_response
      ? <p className="mt-4 rounded-md bg-side px-4 py-3 text-[15px]"><strong>Founder replied</strong> to &quot;{task.attention_reason}&quot;: {task.attention_response}</p>
      : null;
  }
  return (
    <section aria-label="Founder request" className="mt-4 rounded-[10px] border-2 border-ink p-4">
      <p className="text-sm text-muted">Needs the founder: {task.attention_type}</p>
      <p className="mt-1 font-bold">{task.attention_reason}</p>
      {isFounder ? (
        <div className="mt-3">
          <label className="label" htmlFor="founder-response">Your response</label>
          <textarea id="founder-response" className="field" rows={2} maxLength={1000} value={response} onChange={(e) => setResponse(e.target.value)} />
          <button type="button" className="btn btn-primary mt-2" disabled={pending || !response.trim()}
            onClick={() => act(() => respondAttention(task.id, response), () => setResponse(""))}>Send response and clear</button>
          <p className="mt-2 text-sm text-muted">This doesn&apos;t complete the task.</p>
        </div>
      ) : <p className="mt-2 text-sm text-muted">Only the founder can answer and clear this.</p>}
    </section>
  );
}

function CancelTask({ data, action: { act, pending } }: { data: PanelData; action: TaskAction }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const openFollowUps = data.followUps.filter((f) => f.status === "open");
  const decided = openFollowUps.every((f) => choices[f.id]);
  const name = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? "the contact";
  return (
    <div>
      <button type="button" className="link min-h-11 cursor-pointer text-[15px]" aria-expanded={open} onClick={() => setOpen(!open)}>Cancel this task</button>
      {open && (
        <div className="mt-2 space-y-3 rounded-md bg-side p-4">
          <div>
            <label className="label" htmlFor="cancel-reason">Why is it being cancelled?</label>
            <input id="cancel-reason" className="field" maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {openFollowUps.map((f) => (
            <div key={f.id}>
              <label className="label" htmlFor={`cancel-${f.id}`}>Open follow-up with {name(f.stakeholder_id)}: {f.description}</label>
              <select id={`cancel-${f.id}`} className="field" value={choices[f.id] ?? ""} onChange={(e) => setChoices({ ...choices, [f.id]: e.target.value })}>
                <option value="">Choose what happens to it</option><option value="keep">Keep it open</option><option value="cancel">Cancel it too</option>
              </select>
            </div>
          ))}
          {data.dependants.length > 0 && <p className="text-[15px]">These tasks wait for it and will be flagged: {data.dependants.map((d) => d.title).join("; ")}</p>}
          <button type="button" className="btn btn-primary" disabled={pending || !reason.trim() || !decided}
            onClick={() => act(() => cancelTask(data.task.id, { reason, follow_ups: choices }))}>Cancel the task</button>
        </div>
      )}
    </div>
  );
}

function Reopen({ taskId, action: { act, pending } }: { taskId: string; action: TaskAction }) {
  const [reason, setReason] = useState("");
  return (
    <div className="mt-3">
      <label className="label" htmlFor="reopen-reason">Reopen: say why</label>
      <div className="flex flex-wrap gap-2">
        <input id="reopen-reason" className="field min-w-0 flex-1" maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
        <button type="button" className="btn btn-quiet" disabled={pending || !reason.trim()} onClick={() => act(() => reopenTask(taskId, reason), () => setReason(""))}>Reopen task</button>
      </div>
    </div>
  );
}

function WaitsFor({ data, open, action: { act, pending } }: { data: PanelData; open: boolean; action: TaskAction }) {
  const [dependsOn, setDependsOn] = useState("");
  const [external, setExternal] = useState("");
  const add = (input: { depends_on: string; external: string }) => act(() => addDependency(data.task.id, input), () => { setDependsOn(""); setExternal(""); });
  const linked = new Set(data.links.filter((l) => l.state !== "resolved").map((l) => l.taskId));
  return (
    <section aria-labelledby="waits-heading" className={section}>
      <h3 id="waits-heading" className={heading}>Waits for</h3>
      {data.links.length === 0 ? <p className="mt-1 text-[15px] text-muted">Nothing.</p> : (
        <ul className="mt-2">
          {data.links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span className="min-w-0 flex-1 text-[15px]">
                {l.taskId ? <Link href={`/tracker?${data.taskQuery}${l.taskId}`} scroll={false} className="link">{l.label}</Link> : l.label}
                <span className="block text-sm text-muted">{l.owner ? `${l.owner}, ` : l.taskId ? "no owner, " : "outside the tracker, "}{LINK_WORDS[l.state]}</span>
              </span>
              {open && l.state !== "done" && (
                <button type="button" className="btn btn-quiet btn-small" disabled={pending}
                  onClick={() => act(() => setDependencyResolved(l.id, l.state !== "resolved"))}>
                  {l.state === "resolved" ? "Wait for it again" : "No longer waiting"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-3 space-y-3">
          <div>
            <label className="label" htmlFor="add-link">Wait for another task</label>
            <div className="flex flex-wrap gap-2">
              <select id="add-link" className="field min-w-0 flex-1" value={dependsOn} onChange={(e) => setDependsOn(e.target.value)}>
                <option value="">Choose a task</option>
                {data.waitable.filter((t) => !linked.has(t.id)).map((t) => <option key={t.id} value={t.id}>{t.title} ({t.owner ?? "no owner"})</option>)}
              </select>
              <button type="button" className="btn btn-quiet" disabled={pending || !dependsOn} onClick={() => add({ depends_on: dependsOn, external: "" })}>Add task link</button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="add-external">Or something outside the tracker</label>
            <div className="flex flex-wrap gap-2">
              <input id="add-external" className="field min-w-0 flex-1" maxLength={600} value={external} onChange={(e) => setExternal(e.target.value)} />
              <button type="button" className="btn btn-quiet" disabled={pending || !external.trim()} onClick={() => add({ depends_on: "", external })}>Add</button>
            </div>
          </div>
        </div>
      )}
      {data.dependants.length > 0 && (
        <p className="mt-3 text-[15px] text-body">
          Waiting for this task:{" "}
          {data.dependants.map((d, i) => <span key={d.id}>{i > 0 && "; "}<Link href={`/tracker?${data.taskQuery}${d.id}`} scroll={false} className="link">{d.title}</Link></span>)}
        </p>
      )}
    </section>
  );
}

export function TaskPanel({ data }: { data: PanelData }) {
  const action = useTaskAction();
  const { task } = data;
  const open = isOpen(task);
  const name = (id: string | null) => data.people.find((p) => p.id === id)?.name ?? null;
  const openFollowUps = data.followUps.filter((f) => f.status === "open").length;

  return (
    <div className="pt-5">
      <div className="flex flex-wrap gap-2">
        <Chip tone={task.status === "blocked" ? "warn" : task.status === "completed" ? "good" : "plain"}>{STATUS_NAME[task.status]}</Chip>
        {data.chips.map((c) => <Chip key={c.text} tone={c.tone}>{c.text}</Chip>)}
        {!data.source && <Chip>Manual</Chip>}
      </div>
      <h2 className="mt-3 break-words text-xl font-bold leading-snug">{task.title}</h2>
      <p className="mt-1 text-[15px] text-body">
        {name(task.owner_id) ?? "No owner"}, {task.due_date ? `due ${formatDate(task.due_date)}` : "no due date"}
      </p>

      <Founder key={String(task.founder_attention)} task={task} isFounder={data.isFounder} action={action} />

      <section aria-label="Status" className="mt-5">
        {task.blocked_reason && <p className="mb-3 text-[15px]"><strong>Blocked:</strong> {task.blocked_reason}</p>}
        {open ? (
          <>
            <StatusControls task={task} hasOpenLink={data.links.some((l) => l.state === "waiting" || l.state === "cancelled")} openFollowUps={openFollowUps} action={action} />
            <div className="mt-1 flex flex-wrap items-start gap-x-6">
              {!task.founder_attention && <AttentionRequest taskId={task.id} action={action} />}
              <CancelTask data={data} action={action} />
            </div>
          </>
        ) : (
          <div className="rounded-md bg-side p-4 text-[15px]">
            {task.status === "completed"
              ? <p><strong>Completed</strong> by {data.completedBy ?? "someone"} on {formatDate(todayInIndia(new Date(task.completed_at!)))}.{task.completion_note ? ` ${task.completion_note}` : ""}</p>
              : <p><strong>Cancelled:</strong> {task.cancel_reason}</p>}
            {openFollowUps > 0 && <p className="mt-2 font-semibold">A follow-up is still open. Check whether it&apos;s still needed.</p>}
            <Reopen taskId={task.id} action={action} />
          </div>
        )}
        <Outcome result={action.result} />
      </section>

      <section aria-labelledby="details-heading" className={section}>
        <h3 id="details-heading" className={`${heading} mb-3`}>Details</h3>
        {open
          ? <TaskForm key={task.updated_at} task={task} people={data.people} action={action} />
          : <p className="text-[15px] text-body">{task.description ?? "No further details."}{task.priority ? ` Priority: ${task.priority}.` : ""}</p>}
        {(task.deadline_text || task.original_due_date !== task.due_date) && (
          <p className="mt-2 text-sm text-muted">
            {task.deadline_text ? `The notes said "${task.deadline_text}". ` : ""}
            {task.original_due_date !== task.due_date ? `First due date: ${task.original_due_date ? formatDate(task.original_due_date) : "none"}.` : ""}
          </p>
        )}
      </section>

      <section aria-labelledby="source-heading" className={section}>
        <h3 id="source-heading" className={heading}>Source</h3>
        {data.source ? (
          <figure className="mt-2 border-l-[3px] border-mark-line pl-4">
            {data.source.quote && <blockquote className="leading-7"><mark className="bg-mark px-1 text-ink">{data.source.quote}</mark></blockquote>}
            <figcaption className="mt-1 text-[15px] text-muted">
              <Link href={`/meetings/${data.source.meetingId}`} className="link">{data.source.meetingTitle}</Link>, {formatDate(data.source.meetingDate)}
              {data.source.approvedBy ? `. Approved by ${data.source.approvedBy}` : ""}
            </figcaption>
          </figure>
        ) : <p className="mt-1 text-[15px] text-body">Added by hand. There is no meeting source.</p>}
      </section>

      <WaitsFor data={data} open={open} action={action} />
      <FollowUps taskId={task.id} taskOpen={open} followUps={data.followUps} people={data.people} />

      <section aria-labelledby="history-heading" className={section}>
        <h3 id="history-heading" className={heading}>History</h3>
        <ol className="mt-2">
          {data.history.map((h) => (
            <li key={h.id} className="border-b border-line py-2 text-[15px]">
              {h.lines.map((line, i) => <p key={i} className="break-words">{line}</p>)}
              <p className="text-sm text-muted">{h.who}, {h.when}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
