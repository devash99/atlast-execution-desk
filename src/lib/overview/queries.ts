import { createClient } from "../supabase/server";
import type { UnreviewedItem } from "./rules";

/** Items still waiting for a person to settle them. Staff only, by row security. */
export async function loadUnreviewed() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("extracted_items")
    .select("id, meeting_id, item_type, description, review_status, review_note")
    .in("review_status", ["pending_review", "needs_clarification"]).order("created_at");
  if (error) throw new Error("The Overview could not be loaded.");
  return data as UnreviewedItem[];
}

/** The verified quote and saved notes behind each founder request. */
export async function loadSources(itemIds: string[], meetingIds: string[]) {
  if (itemIds.length === 0) return { quotes: new Map<string, string>(), notes: new Map<string, string>() };
  const supabase = await createClient();
  const [items, meetings] = await Promise.all([
    supabase.from("extracted_items").select("id, source_evidence, evidence_verified").in("id", itemIds),
    supabase.from("meetings").select("id, raw_notes").in("id", meetingIds),
  ]);
  if (items.error || meetings.error) throw new Error("The Overview could not be loaded.");
  return {
    quotes: new Map(items.data.filter((i) => i.evidence_verified && i.source_evidence).map((i) => [i.id as string, i.source_evidence as string])),
    notes: new Map(meetings.data.map((m) => [m.id as string, m.raw_notes as string])),
  };
}

export async function loadLastReminderRun() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("automation_runs").select("completed_at")
    .eq("job_name", "daily_reminders").eq("status", "succeeded").order("completed_at", { ascending: false }).limit(1);
  if (error) throw new Error("The Overview could not be loaded.");
  return (data[0]?.completed_at as string | undefined) ?? null;
}
