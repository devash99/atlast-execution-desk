/**
 * The dashboard rules, in one place so every screen counts the same way.
 * All "today" comparisons use the date in India. Dates are YYYY-MM-DD text, which sorts correctly.
 */
export type TaskStatus = "pending" | "in_progress" | "blocked" | "completed" | "cancelled";

export const STATUS_NAME: Record<TaskStatus, string> = {
  pending: "Pending", in_progress: "In progress", blocked: "Blocked", completed: "Completed", cancelled: "Cancelled",
};

export type Task = {
  id: string; title: string; description: string | null; status: TaskStatus;
  owner_id: string | null; due_date: string | null; original_due_date: string | null; deadline_text: string | null;
  priority: string | null; blocked_reason: string | null;
  founder_attention: boolean; attention_type: string | null; attention_reason: string | null; attention_response: string | null;
  completion_note: string | null; completed_by: string | null; completed_at: string | null;
  cancel_reason: string | null; reopen_reason: string | null;
  source_meeting_id: string | null; extracted_item_id: string | null;
  created_by: string; approved_by: string | null; created_at: string; updated_at: string;
};

export type Dependency = {
  id: string; task_id: string; depends_on_task_id: string | null; external_description: string | null;
  resolved_at: string | null; resolved_by: string | null;
};

export type FollowUp = {
  id: string; task_id: string | null; stakeholder_id: string | null; assigned_to: string | null;
  description: string; due_date: string | null; status: "open" | "done" | "cancelled"; outcome_note: string | null;
};

export const todayInIndia = (now: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

export function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

type Dated = Pick<Task, "status" | "due_date">;
export const isOpen = (task: Pick<Task, "status">) => task.status !== "completed" && task.status !== "cancelled";
export const isOverdue = (task: Dated, today: string) => isOpen(task) && task.due_date !== null && task.due_date < today;
/** Due today through three days ahead. */
export const isDueSoon = (task: Dated, today: string) =>
  isOpen(task) && task.due_date !== null && task.due_date >= today && task.due_date <= addDays(today, 3);
export const needsClarification = (task: Pick<Task, "status" | "owner_id" | "due_date">) =>
  isOpen(task) && (!task.owner_id || !task.due_date);

export type LinkState = "resolved" | "done" | "cancelled" | "waiting";
export function linkState(link: Dependency, tasks: Map<string, Pick<Task, "status">>): LinkState {
  if (link.resolved_at) return "resolved";
  const other = link.depends_on_task_id ? tasks.get(link.depends_on_task_id) : undefined;
  if (other?.status === "completed") return "done";
  if (other?.status === "cancelled") return "cancelled";
  return "waiting";
}

/** Blocked, with at least one link and every link satisfied. A person still changes the status. */
export function readyToUnblock(task: Pick<Task, "status">, links: Dependency[], tasks: Map<string, Pick<Task, "status">>) {
  return task.status === "blocked" && links.length > 0
    && links.every((link) => ["resolved", "done"].includes(linkState(link, tasks)));
}

export const SHOW_LABEL = {
  overdue: "Overdue", due_soon: "Due soon", blocked: "Blocked", ready: "Ready to unblock",
  clarification: "Needs clarification", founder: "Needs founder",
} as const;
export type Show = keyof typeof SHOW_LABEL;
export type Filters = { state: "open" | "closed" | "all"; show: Show | ""; owner: string; meeting: string; q: string };

export function parseFilters(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const state = one("state"), show = one("show");
  return {
    state: state === "closed" || state === "all" ? state : "open",
    show: Object.hasOwn(SHOW_LABEL, show) ? (show as Show) : "",
    owner: one("owner"), meeting: one("meeting"), q: one("q").slice(0, 100).trim(),
  };
}

/** The filters as a query string, leaving out defaults. */
export function filterQuery(filters: Filters, extra: Record<string, string> = {}) {
  const query = new URLSearchParams();
  if (filters.state !== "open") query.set("state", filters.state);
  for (const key of ["show", "owner", "meeting", "q"] as const) if (filters[key]) query.set(key, filters[key]);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const text = query.toString();
  return text ? `?${text}` : "";
}

export function filterTasks(tasks: Task[], links: Dependency[], filters: Filters, today: string) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const search = filters.q.toLowerCase();
  const matches: Record<Show, (t: Task) => boolean> = {
    overdue: (t) => isOverdue(t, today),
    due_soon: (t) => isDueSoon(t, today),
    blocked: (t) => t.status === "blocked",
    ready: (t) => readyToUnblock(t, links.filter((l) => l.task_id === t.id), byId),
    clarification: needsClarification,
    founder: (t) => t.founder_attention,
  };
  return tasks
    .filter((t) => filters.state === "all" || isOpen(t) === (filters.state === "open"))
    .filter((t) => !filters.show || matches[filters.show](t))
    .filter((t) => !filters.owner || (filters.owner === "none" ? !t.owner_id : t.owner_id === filters.owner))
    .filter((t) => !filters.meeting || (filters.meeting === "manual" ? !t.source_meeting_id : t.source_meeting_id === filters.meeting))
    .filter((t) => !search || t.title.toLowerCase().includes(search))
    // earliest due date first; undated last; then oldest first
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.created_at.localeCompare(b.created_at));
}
