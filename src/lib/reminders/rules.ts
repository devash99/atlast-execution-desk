import { addDays, todayInIndia, type FollowUp, type Task } from "../tasks/rules";

export type Reminder = {
  id: string; task_id: string | null; follow_up_id: string | null; kind: "due_soon" | "overdue";
  target_due_date: string; recipient_id: string | null; draft_message: string;
  status: "open" | "handled" | "dismissed" | "obsolete"; handled_by: string | null; handled_at: string | null;
};

export type Run = {
  status: "running" | "succeeded" | "failed"; completed_at: string | null; error_message: string | null;
};

/**
 * The job is scheduled for 8:00 AM India time. The list is stale when no run has succeeded since
 * the latest scheduled time, allowing 30 minutes for the job to finish. A manual run counts.
 */
export function isStale(lastSuccess: string | null, now: Date = new Date()) {
  if (!lastSuccess) return true;
  const eight = (day: string) => new Date(`${day}T08:00:00+05:30`).getTime();
  const today = todayInIndia(now);
  const expected = now.getTime() >= eight(today) + 30 * 60_000 ? eight(today) : eight(addDays(today, -1));
  return new Date(lastSuccess).getTime() < expected;
}

export type ReminderFilters = { status: "open" | "handled" | "obsolete"; kind: "" | "overdue" | "due_soon"; outside: boolean };

export function parseReminderFilters(params: Record<string, string | string[] | undefined>): ReminderFilters {
  const status = params.status, kind = params.kind;
  return {
    status: status === "handled" || status === "obsolete" ? status : "open",
    kind: kind === "overdue" || kind === "due_soon" ? kind : "",
    outside: params.outside === "1",
  };
}

/** A follow-up is always with an outside contact; a task reminder is when an outside person owns the task. */
export function involvesOutside(reminder: Reminder, tasks: Map<string, Pick<Task, "owner_id">>, external: Set<string>) {
  if (reminder.follow_up_id) return true;
  const owner = reminder.task_id ? tasks.get(reminder.task_id)?.owner_id : null;
  return Boolean(owner && external.has(owner));
}

/** Overdue first, then by the date the reminder is about. */
export function filterReminders(
  reminders: Reminder[], filters: ReminderFilters, outside: (r: Reminder) => boolean,
) {
  return reminders
    .filter((r) => r.status === filters.status)
    .filter((r) => !filters.kind || r.kind === filters.kind)
    .filter((r) => !filters.outside || outside(r))
    .sort((a, b) => (a.kind === b.kind ? a.target_due_date.localeCompare(b.target_due_date) : a.kind === "overdue" ? -1 : 1));
}

export type FollowUpFilters = { state: "open" | "closed"; contact: string };

export function parseFollowUpFilters(params: Record<string, string | string[] | undefined>): FollowUpFilters {
  return { state: params.state === "closed" ? "closed" : "open", contact: typeof params.contact === "string" ? params.contact : "" };
}

/** Earliest date first; undated last. */
export function filterFollowUps(followUps: FollowUp[], filters: FollowUpFilters) {
  return followUps
    .filter((f) => (f.status === "open") === (filters.state === "open"))
    .filter((f) => !filters.contact || f.stakeholder_id === filters.contact)
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
}

/** What the run did, in words, from the summary the database returns. */
export function runMessage(summary: { created: number; restored: number; retired: number }) {
  const parts: string[] = [];
  const added = summary.created + summary.restored;
  if (added) parts.push(`${added} added`);
  if (summary.retired) parts.push(`${summary.retired} out of date removed`);
  return parts.length ? `Reminders updated: ${parts.join(", ")}.` : "Reminders are already up to date. Nothing was added.";
}
