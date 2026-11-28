import {
  addDays, isDueSoon, isOpen, isOverdue, linkState, type Dependency, type FollowUp, type Task,
} from "../tasks/rules";

/** The founder Overview, worked out from saved records only. See the frozen blueprint for each view's meaning. */

export type UnreviewedItem = {
  id: string; meeting_id: string; item_type: "action" | "decision" | "suggestion" | "open_question";
  description: string; review_status: "pending_review" | "needs_clarification"; review_note: string | null;
};

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const byDue = <T extends { due_date: string | null }>(a: T, b: T) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");

/** Unfinished tasks that are still waiting for this one. */
export function waitingOn(taskId: string, tasks: Task[], links: Dependency[]) {
  const ids = new Set(links.filter((l) => l.depends_on_task_id === taskId && !l.resolved_at).map((l) => l.task_id));
  return tasks.filter((t) => ids.has(t.id) && isOpen(t));
}

/**
 * Open founder requests. The one holding up the most unfinished work comes first, then the
 * earliest due date. A request stays listed until the founder answers, even if its task was closed.
 */
export function founderQueue(tasks: Task[], links: Dependency[]) {
  const held = new Map(tasks.map((t) => [t.id, waitingOn(t.id, tasks, links).length]));
  return tasks.filter((t) => t.founder_attention)
    .sort((a, b) => held.get(b.id)! - held.get(a.id)! || byDue(a, b) || a.created_at.localeCompare(b.created_at));
}

export type ChainStep = { id: string; label: string; taskId: string | null; state: "done" | "cancelled" | "waiting" | "current" | "later"; ownerId: string | null; status: Task["status"] | null };

/** What comes before this task, the task itself, and what is waiting for it. Empty if it has no links. */
export function dependencyChain(task: Task, tasks: Task[], links: Dependency[]): ChainStep[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const before: ChainStep[] = links.filter((l) => l.task_id === task.id && !l.resolved_at).map((l) => {
    const other = l.depends_on_task_id ? byId.get(l.depends_on_task_id) : undefined;
    const state = linkState(l, byId);
    return {
      id: l.id, taskId: other?.id ?? null, label: l.external_description ?? other?.title ?? "Another task",
      state: state === "done" || state === "cancelled" ? state : "waiting", ownerId: other?.owner_id ?? null, status: other?.status ?? null,
    };
  });
  const after: ChainStep[] = waitingOn(task.id, tasks, links)
    .map((t) => ({ id: t.id, taskId: t.id, label: t.title, state: "later", ownerId: t.owner_id, status: t.status }));
  if (before.length === 0 && after.length === 0) return [];
  return [...before, { id: task.id, taskId: task.id, label: task.title, state: "current", ownerId: task.owner_id, status: task.status }, ...after];
}

/**
 * Possible commitments nobody has settled: actions still waiting for review, and anything a
 * reviewer marked as needing clarification, whatever its type. Oldest meeting first.
 */
export function unverified(items: UnreviewedItem[], meetingDate: Map<string, string>, today: string) {
  return items
    .filter((i) => i.review_status === "needs_clarification" || i.item_type === "action")
    .map((i) => ({ ...i, age: Math.max(0, daysBetween(meetingDate.get(i.meeting_id) ?? today, today)) }))
    .sort((a, b) => b.age - a.age);
}

/** Every open follow-up with an outside contact, soonest first, undated last. */
export function externalFollowUps(followUps: FollowUp[], today: string) {
  return followUps.filter((f) => f.status === "open" && f.stakeholder_id)
    .sort(byDue)
    .map((f) => ({ ...f, urgent: f.due_date !== null && f.due_date <= addDays(today, 3) }));
}

export function taskViews(tasks: Task[], today: string) {
  const sorted = [...tasks].sort((a, b) => byDue(a, b) || a.created_at.localeCompare(b.created_at));
  return {
    overdue: sorted.filter((t) => isOverdue(t, today)),
    blocked: sorted.filter((t) => t.status === "blocked"),
    dueSoon: sorted.filter((t) => isDueSoon(t, today)),
    pendingCount: tasks.filter(isOpen).length,
  };
}

/** The lines of the saved notes around a quote: its own paragraph. Null if the quote isn't there. */
export function sourceContext(notes: string, quote: string) {
  const at = notes.indexOf(quote);
  if (at < 0) return null;
  const start = notes.lastIndexOf("\n\n", at);
  const end = notes.indexOf("\n\n", at + quote.length);
  return {
    before: notes.slice(start < 0 ? 0 : start + 2, at),
    quote,
    after: notes.slice(at + quote.length, end < 0 ? notes.length : end),
  };
}
