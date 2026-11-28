import { createClient } from "../supabase/server";
import type { ReviewItem } from "./rules";

const OPEN = ["pending_review", "needs_clarification"];

/** Meetings that still have items to review, oldest meeting first. */
export async function listReviewQueue() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("extracted_items")
    .select("meeting_id, review_status, meetings!extracted_items_meeting_id_fkey(title, meeting_date)").in("review_status", OPEN);
  if (error) throw new Error("The review list could not be loaded.");
  const queue = new Map<string, { id: string; title: string; date: string; waiting: number; unclear: number }>();
  for (const row of data) {
    const meeting = row.meetings as unknown as { title: string; meeting_date: string };
    const entry = queue.get(row.meeting_id)
      ?? { id: row.meeting_id, title: meeting.title, date: meeting.meeting_date, waiting: 0, unclear: 0 };
    if (row.review_status === "needs_clarification") entry.unclear++;
    else entry.waiting++;
    queue.set(row.meeting_id, entry);
  }
  return [...queue.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export async function listReviewItems(meetingId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("extracted_items")
    .select("id, origin, item_type, description, source_evidence, evidence_start, evidence_verified, owner_text, owner_person_id, deadline_text, due_date, priority, dependency_text, follow_up_text, flags, review_status, review_note")
    .eq("meeting_id", meetingId).neq("review_status", "superseded")
    .order("evidence_start", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throw new Error("Items could not be loaded.");
  return data as ReviewItem[];
}

/** Tasks a new task can wait for. */
export async function listWaitableTasks() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks")
    .select("id, title, status, owner:people!tasks_owner_id_fkey(full_name), meeting:meetings!tasks_source_meeting_id_fkey(title)")
    .not("status", "in", "(completed,cancelled)").order("created_at");
  if (error) throw new Error("Tasks could not be loaded.");
  return data.map((t) => ({
    id: t.id as string, title: t.title as string,
    owner: (t.owner as unknown as { full_name: string } | null)?.full_name ?? null,
    meeting: (t.meeting as unknown as { title: string } | null)?.title ?? null,
  }));
}

export async function listActiveDecisions() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("decisions")
    .select("id, description, meetings!decisions_meeting_id_fkey(title, meeting_date)").eq("status", "active").order("created_at");
  if (error) throw new Error("Decisions could not be loaded.");
  return data.map((d) => {
    const m = d.meetings as unknown as { title: string; meeting_date: string };
    return { id: d.id as string, description: d.description as string, meeting: m.title, date: m.meeting_date };
  });
}

/** What a meeting has produced. */
export async function listOutcomes(meetingId: string) {
  const supabase = await createClient();
  const [tasks, decisions] = await Promise.all([
    supabase.from("tasks")
      .select("id, title, status, due_date, owner:people!tasks_owner_id_fkey(full_name)")
      .eq("source_meeting_id", meetingId).order("created_at"),
    supabase.from("decisions").select("id, description, status").eq("meeting_id", meetingId).order("created_at"),
  ]);
  if (tasks.error || decisions.error) throw new Error("Outcomes could not be loaded.");
  return {
    tasks: tasks.data.map((t) => ({
      id: t.id as string, title: t.title as string, status: t.status as string, due: t.due_date as string | null,
      owner: (t.owner as unknown as { full_name: string } | null)?.full_name ?? null,
    })),
    decisions: decisions.data as { id: string; description: string; status: string }[],
  };
}
