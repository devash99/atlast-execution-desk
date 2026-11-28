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
