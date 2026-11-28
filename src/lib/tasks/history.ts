import { formatDate } from "../dates";
import { STATUS_NAME, type TaskStatus } from "./rules";

export type LogRow = {
  id: string; actor_id: string | null; entity_type: string; entity_id: string; action: string;
  old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; created_at: string;
};

type Names = { person: (id: unknown) => string; task: (id: unknown) => string };

const text = (value: unknown) => (typeof value === "string" ? value : "");
const day = (value: unknown) => (text(value) ? formatDate(text(value)) : "none");

/** One history row as plain sentences. The database writes the rows; this only words them. */
export function describeLog(log: LogRow, names: Names): string[] {
  const before = log.old_values ?? {}, after = log.new_values ?? {};
  const changed = (key: string) => log.action === "update" && JSON.stringify(before[key]) !== JSON.stringify(after[key]);
  const lines: string[] = [];

  if (log.entity_type === "extracted_items") {
    if (changed("review_status") && after.review_status === "needs_clarification") lines.push(`Queried during review: ${text(after.review_note)}`);
    if (changed("review_status") && after.review_status === "approved") lines.push("Approved at review");
  }

  if (log.entity_type === "tasks") {
    if (log.action === "insert") lines.push("Task created");
    if (changed("status")) {
      let line = `Status: ${STATUS_NAME[before.status as TaskStatus]} to ${STATUS_NAME[after.status as TaskStatus]}`;
      if (after.status === "blocked" && after.blocked_reason) line += ` (${text(after.blocked_reason)})`;
      if (after.status === "completed" && after.completion_note) line += ` (${text(after.completion_note)})`;
      if (after.status === "cancelled") line += ` (${text(after.cancel_reason)})`;
      if (["completed", "cancelled"].includes(text(before.status))) line += `. Reopened because: ${text(after.reopen_reason)}`;
      lines.push(line);
    } else if (changed("blocked_reason")) lines.push(`Blocker: ${text(after.blocked_reason) || "cleared"}`);
    if (changed("title")) lines.push(`Title changed from "${text(before.title)}"`);
    if (changed("description")) lines.push("Details changed");
    if (changed("owner_id")) lines.push(`Owner: ${names.person(before.owner_id)} to ${names.person(after.owner_id)}`);
    if (changed("due_date")) lines.push(`Due date: ${day(before.due_date)} to ${day(after.due_date)}`);
    if (changed("priority")) lines.push(`Priority: ${text(before.priority) || "none"} to ${text(after.priority) || "none"}`);
    if (changed("founder_attention")) {
      lines.push(after.founder_attention ? `Founder asked: ${text(after.attention_reason)}` : `Founder answered: ${text(after.attention_response)}`);
    }
  }

  if (log.entity_type === "task_dependencies") {
    const what = text(after.external_description) || names.task(after.depends_on_task_id);
    if (log.action === "insert") lines.push(`Now waits for: ${what}`);
    if (changed("resolved_at")) lines.push(after.resolved_at ? `No longer waiting for: ${what}` : `Waiting again for: ${what}`);
  }

  if (log.entity_type === "follow_ups") {
    const who = names.person(after.stakeholder_id);
    if (log.action === "insert") lines.push(`Follow-up added with ${who}`);
    if (changed("status")) {
      const word = after.status === "done" ? "done" : after.status === "cancelled" ? "cancelled" : "reopened";
      lines.push(`Follow-up with ${who} ${word}${after.outcome_note ? ` (${text(after.outcome_note)})` : ""}`);
    }
    if (changed("due_date")) lines.push(`Follow-up date: ${day(before.due_date)} to ${day(after.due_date)}`);
    if (changed("description")) lines.push(`Follow-up wording: "${text(after.description)}"`);
    if (changed("assigned_to")) lines.push(`Follow-up by: ${names.person(before.assigned_to)} to ${names.person(after.assigned_to)}`);
    if (changed("stakeholder_id")) lines.push(`Follow-up contact: ${names.person(before.stakeholder_id)} to ${who}`);
  }
  return lines;
}
