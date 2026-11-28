"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runMessage } from "@/lib/reminders/rules";
import { createClient } from "@/lib/supabase/server";
import {
  AttentionInput, CancelInput, DependencyInput, FollowUpInput, FollowUpStatus,
  ReasonInput, ResponseInput, StatusChange, TaskInput,
} from "@/lib/tasks/schema";
import { isStaff, requireViewer, type Role } from "@/lib/viewer";

export type TaskResult = { ok: true; message: string; id?: string } | { ok: false; message: string };

const NOT_SAVED = "That wasn't saved. Check your connection and try again.";
const NOT_ALLOWED = "Your account isn't allowed to do that.";

type Db = Awaited<ReturnType<typeof createClient>>;
type Reply = PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;

function refreshPages() {
  for (const path of ["/overview", "/tracker", "/follow-ups", "/my-tasks"]) revalidatePath(path);
  revalidatePath("/meetings", "layout");
}

/**
 * Checks the role and input, calls one database function, and reports only what really happened.
 * "anyone" still means only their own tasks for a member: the database enforces that.
 */
async function run<T>(
  allow: "anyone" | "staff" | "founder", ids: string[], schema: z.ZodType<T>, input: unknown,
  call: (db: Db, value: T) => Reply, message: (value: T) => string,
): Promise<TaskResult> {
  const viewer = await requireViewer();
  const allowed: Record<typeof allow, (role: Role) => boolean> = { anyone: () => true, staff: isStaff, founder: (r) => r === "admin" };
  if (!allowed[allow](viewer.role)) return { ok: false, message: NOT_ALLOWED };
  if (!ids.every((id) => z.guid().safeParse(id).success)) return { ok: false, message: "That record wasn't found. Refresh the page." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the values and try again." };

  const { data, error } = await call(await createClient(), parsed.data);
  if (error) {
    // RV001 messages are written in the database for the person using the app
    if (error.code === "RV001") return { ok: false, message: error.message };
    console.error("task action failed", error.code);
    return { ok: false, message: error.code === "42501" ? NOT_ALLOWED : NOT_SAVED };
  }
  refreshPages();
  return { ok: true, message: message(parsed.data), id: typeof data === "string" ? data : undefined };
}

export async function changeStatus(taskId: string, input: unknown) {
  return run("anyone", [taskId], StatusChange, input,
    (db, v) => db.rpc("update_task_status", { p_task_id: taskId, p_status: v.status, p_note: v.note, p_followups_reviewed: v.followups_reviewed }),
    (v) => (v.status === "completed" ? "Task completed." : "Status saved."));
}

export async function cancelTask(taskId: string, input: unknown) {
  return run("staff", [taskId], CancelInput, input,
    (db, v) => db.rpc("cancel_task", { p_task_id: taskId, p_reason: v.reason, p_follow_ups: v.follow_ups }),
    () => "Task cancelled.");
}

export async function reopenTask(taskId: string, reason: unknown) {
  return run("staff", [taskId], ReasonInput, reason,
    (db, v) => db.rpc("reopen_task", { p_task_id: taskId, p_reason: v }), () => "Task reopened as Pending.");
}

export async function saveTask(taskId: string | null, input: unknown) {
  return run("staff", taskId ? [taskId] : [], TaskInput, input,
    (db, p) => db.rpc("save_task", { p_task_id: taskId, p }),
    () => (taskId ? "Changes saved." : "Task created."));
}

export async function addDependency(taskId: string, input: unknown) {
  return run("staff", [taskId], DependencyInput, input,
    (db, v) => db.rpc("add_dependency", { p_task_id: taskId, p_depends_on: v.depends_on || null, p_external: v.external || null }),
    () => "Dependency added.");
}

export async function setDependencyResolved(dependencyId: string, resolved: unknown) {
  return run("staff", [dependencyId], z.boolean(), resolved,
    (db, v) => db.rpc("set_dependency_resolved", { p_dependency_id: dependencyId, p_resolved: v }),
    (v) => (v ? "Marked as no longer waiting." : "Marked as waiting again."));
}

export async function saveFollowUp(taskId: string, followUpId: string | null, input: unknown) {
  return run("staff", followUpId ? [taskId, followUpId] : [taskId], FollowUpInput, input,
    (db, p) => db.rpc("save_follow_up", { p_follow_up_id: followUpId, p_task_id: taskId, p }),
    () => (followUpId ? "Follow-up saved." : "Follow-up added."));
}

export async function setFollowUpStatus(followUpId: string, input: unknown) {
  return run("staff", [followUpId], FollowUpStatus, input,
    (db, v) => db.rpc("set_follow_up_status", { p_follow_up_id: followUpId, p_status: v.status, p_note: v.note }),
    (v) => (v.status === "open" ? "Follow-up reopened." : "Follow-up closed. The task is unchanged."));
}

export async function requestAttention(taskId: string, input: unknown) {
  return run("anyone", [taskId], AttentionInput, input,
    (db, v) => db.rpc("request_founder_attention", { p_task_id: taskId, p_type: v.type, p_reason: v.reason }),
    () => "Sent to the founder.");
}

export async function respondAttention(taskId: string, response: unknown) {
  return run("founder", [taskId], ResponseInput, response,
    (db, v) => db.rpc("respond_founder_attention", { p_task_id: taskId, p_response: v }),
    () => "Response saved. The request is cleared.");
}

const RunSummary = z.union([
  z.object({ failed: z.literal(true) }),
  z.object({ created: z.number(), restored: z.number(), retired: z.number() }),
]);

/** A failed run comes back as a result, not an error, so that the database can keep its record. */
export async function runRemindersNow(): Promise<TaskResult> {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return { ok: false, message: NOT_ALLOWED };
  const { data, error } = await (await createClient()).rpc("run_reminders_now");
  const summary = RunSummary.safeParse(data);
  if (error || !summary.success) {
    console.error("reminder run not confirmed", error?.code);
    if (error?.code === "42501") return { ok: false, message: NOT_ALLOWED };
    return { ok: false, message: "The run couldn't be confirmed. Refresh the page and check the last run time." };
  }
  refreshPages();
  return "failed" in summary.data
    ? { ok: false, message: "The run failed, so no reminders were changed. The failure is recorded. You can run it again." }
    : { ok: true, message: runMessage(summary.data) };
}

export async function setReminderStatus(reminderId: string, status: unknown) {
  return run("staff", [reminderId], z.enum(["open", "handled"]), status,
    (db, v) => db.rpc("set_reminder_status", { p_reminder_id: reminderId, p_status: v }),
    (v) => (v === "handled" ? "Marked as handled. The task is unchanged." : "Moved back to the list to handle."));
}
