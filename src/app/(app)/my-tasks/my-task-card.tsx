"use client";

import { AttentionRequest } from "@/components/tasks/attention-request";
import { Chip } from "@/components/tasks/chips";
import { StatusControls } from "@/components/tasks/status-controls";
import { Outcome, useTaskAction } from "@/components/tasks/use-task-action";
import { formatDate } from "@/lib/dates";
import type { MyTask } from "@/lib/tasks/queries";
import { isDueSoon, isOpen, isOverdue, STATUS_NAME } from "@/lib/tasks/rules";

export function MyTaskCard({ task, today }: { task: MyTask; today: string }) {
  const action = useTaskAction();
  const open = isOpen(task);
  const waiting = task.waiting_on.filter((w) => !w.done);
  const ready = task.status === "blocked" && task.waiting_on.length > 0 && waiting.length === 0;

  return (
    <article aria-label={task.title} className="rounded-[10px] border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap gap-2">
        <Chip tone={task.status === "blocked" ? "warn" : task.status === "completed" ? "good" : "plain"}>{STATUS_NAME[task.status]}</Chip>
        {isOverdue(task, today) && <Chip tone="alert">Overdue</Chip>}
        {isDueSoon(task, today) && <Chip tone="warn">Due soon</Chip>}
        {ready && <Chip tone="good">Ready to unblock</Chip>}
      </div>
      <h3 className="mt-3 break-words text-lg font-bold leading-snug">{task.title}</h3>
      <p className="mt-1 text-[15px] text-body">
        {task.due_date ? `Due ${formatDate(task.due_date)}` : "No due date yet"}
        {task.priority ? `, ${task.priority.toLowerCase()} priority` : ""}
      </p>
      {task.description && <p className="mt-2 whitespace-pre-wrap text-[15px] text-body">{task.description}</p>}
      {task.blocked_reason && <p className="mt-3 text-[15px]"><strong>Blocked:</strong> {task.blocked_reason}</p>}
      {task.waiting_on.length > 0 && (
        <div className="mt-3 text-[15px]">
          <p className="font-bold">Waits for</p>
          <ul>
            {task.waiting_on.map((w, index) => (
              <li key={index}>
                {w.label}{w.owner ? ` (${w.owner})` : ""}: <span className="text-muted">{w.done ? "done" : w.cancelled ? "that task was cancelled, so ask your coordinator" : "still waiting"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {task.founder_attention && <p className="mt-3 rounded-md bg-side px-4 py-3 text-[15px]"><strong>Waiting for the founder:</strong> {task.attention_reason}</p>}
      {!task.founder_attention && task.attention_response && <p className="mt-3 rounded-md bg-side px-4 py-3 text-[15px]"><strong>Founder replied:</strong> {task.attention_response}</p>}

      {task.source_evidence ? (
        <figure className="mt-4 border-l-[3px] border-mark-line pl-4">
          <blockquote className="leading-7"><mark className="bg-mark px-1 text-ink">{task.source_evidence}</mark></blockquote>
          <figcaption className="mt-1 text-sm text-muted">
            {task.meeting_title}{task.meeting_date ? `, ${formatDate(task.meeting_date)}` : ""}
            {task.approved_by_name ? `. Approved by ${task.approved_by_name}` : ""}
          </figcaption>
        </figure>
      ) : <p className="mt-4 text-sm text-muted">Added by hand, without meeting notes.</p>}

      {task.status === "completed" && task.completion_note && <p className="mt-3 text-[15px]"><strong>Completion note:</strong> {task.completion_note}</p>}
      {task.status === "cancelled" && <p className="mt-3 text-[15px]"><strong>Cancelled:</strong> {task.cancel_reason}</p>}

      {open && (
        <div className="mt-5 space-y-2 border-t border-line pt-4">
          <StatusControls task={task} hasOpenLink={waiting.length > 0} openFollowUps={0} action={action} />
          {!task.founder_attention && <AttentionRequest taskId={task.id} action={action} />}
        </div>
      )}
      <Outcome result={action.result} />
    </article>
  );
}
