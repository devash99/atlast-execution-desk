import { z } from "zod";
import { createClient } from "../supabase/server";

export async function listPeople() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("people")
    .select("id, full_name, affiliation, kind").eq("is_active", true).order("full_name");
  if (error) throw new Error("People could not be loaded.");
  return data.map((p) => ({
    id: p.id as string, name: p.full_name as string,
    affiliation: p.kind === "external" ? (p.affiliation as string | null) : null,
    external: p.kind === "external",
  }));
}

export async function listMeetings() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("meetings")
    .select("id, title, meeting_date, category, meeting_participants(person_id)")
    .order("meeting_date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw new Error("Meetings could not be loaded.");
  return data;
}

export async function getMeeting(id: string) {
  if (!z.guid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("meetings")
    .select("id, title, meeting_date, category, raw_notes, discussion_points, follow_up_requirements, meeting_participants(person_id)")
    .eq("id", id).maybeSingle();
  if (error) throw new Error("The meeting could not be loaded.");
  return data;
}

export async function listSuggestions(meetingId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("extracted_items")
    .select("id, item_type, description, source_evidence, evidence_verified, owner_text, owner_person_id, deadline_text, due_date, priority, dependency_text, follow_up_text, flags, review_status")
    .eq("meeting_id", meetingId).neq("review_status", "superseded")
    .order("evidence_start", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throw new Error("Suggestions could not be loaded.");
  return data;
}

/** The latest successful AI run, with the notes it read. Each run keeps its own copy. */
export async function latestRun(meetingId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("extraction_runs")
    .select("notes_snapshot, completed_at").eq("meeting_id", meetingId).eq("status", "succeeded")
    .order("completed_at", { ascending: false }).limit(1);
  if (error) throw new Error("The AI run history could not be loaded.");
  return (data[0] as { notes_snapshot: string; completed_at: string } | undefined) ?? null;
}
