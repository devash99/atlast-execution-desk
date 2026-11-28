"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ApprovalInput, EditInput, ManualInput, SplitInput, StatusInput } from "@/lib/review/schema";
import { createClient } from "@/lib/supabase/server";
import { isStaff, requireViewer } from "@/lib/viewer";

export type Result = { ok: true; message: string; id?: string } | { ok: false; message: string };

const NOT_SAVED = "That wasn't saved. Check your connection and try again.";

/** Checks the role and input, calls one database function, and reports only what really happened. */
async function run<T>(
  meetingId: string, schema: z.ZodType<T>, input: unknown,
  call: (supabase: Awaited<ReturnType<typeof createClient>>, value: T) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>,
  success: (data: unknown) => { message: string; id?: string },
): Promise<Result> {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return { ok: false, message: "Only the founder or coordinator can review items." };
  if (!z.guid().safeParse(meetingId).success) return { ok: false, message: "That meeting wasn't found." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the values and try again." };

  const { data, error } = await call(await createClient(), parsed.data);
  if (error) {
    // RV001 messages are written in the database for the reviewer
    if (error.code === "RV001") return { ok: false, message: error.message };
    console.error("review action failed", error.code);
    return { ok: false, message: error.code === "42501" ? "Your account isn't allowed to do that." : NOT_SAVED };
  }
  revalidatePath(`/review/${meetingId}`);
  revalidatePath(`/meetings/${meetingId}`);
  revalidatePath("/review");
  return { ok: true, ...success(data) };
}

const guid = (value: string) => (z.guid().safeParse(value).success ? value : "00000000-0000-0000-0000-000000000000");

export async function approveItem(meetingId: string, itemId: string, input: unknown): Promise<Result> {
  return run(meetingId, ApprovalInput, input,
    (db, p) => db.rpc("approve_item", { p_item_id: guid(itemId), p }),
    (data) => {
      const r = data as { already_approved: boolean; task_id: string | null; decision_id: string | null };
      if (r.already_approved) return { message: "This item was already approved. Nothing new was created." };
      return { message: r.task_id ? "Approved. One task was created." : r.decision_id ? "Approved. The decision is recorded." : "Acknowledged. No task was created." };
    });
}

export async function saveItem(meetingId: string, itemId: string, input: unknown): Promise<Result> {
  return run(meetingId, EditInput, input,
    (db, p) => db.rpc("save_review_item", { p_item_id: guid(itemId), p }),
    () => ({ message: "Changes saved. The item still needs approval." }));
}

export async function setItemStatus(meetingId: string, itemId: string, input: unknown): Promise<Result> {
  let status = "";
  return run(meetingId, StatusInput, input,
    (db, v) => { status = v.status; return db.rpc("set_review_status", { p_item_id: guid(itemId), p_status: v.status, p_note: v.note }); },
    () => ({ message: status === "rejected" ? "Rejected." : status === "needs_clarification" ? "Marked as needing clarification." : "Back in review." }));
}

export async function splitItem(meetingId: string, itemId: string, input: unknown): Promise<Result> {
  return run(meetingId, SplitInput, input,
    (db, p_parts) => db.rpc("split_item", { p_item_id: guid(itemId), p_parts }),
    (count) => ({ message: `Split into ${count} items. Review each one.` }));
}

export async function addItem(meetingId: string, input: unknown): Promise<Result> {
  return run(meetingId, ManualInput, input,
    (db, v) => db.rpc("add_manual_item", { p_meeting_id: meetingId, p_quote: v.quote, p_item_type: v.item_type, p_description: v.description }),
    (id) => ({ message: "Item added. Check its details, then approve it.", id: id as string }));
}
