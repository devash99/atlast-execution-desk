"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkItem } from "@/lib/extraction/check";
import { extractWithGemini, isConfigured, modelName, PROVIDER } from "@/lib/extraction/gemini";
import { PROMPT_VERSION, userPrompt } from "@/lib/extraction/prompt";
import { getMeeting } from "@/lib/meetings/queries";
import { createClient } from "@/lib/supabase/server";
import { isStaff, requireViewer } from "@/lib/viewer";

export type ExtractState = { error?: string; done?: string };

export async function extractActions(meetingId: string): Promise<ExtractState> {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return { error: "Only the founder or coordinator can extract actions." };
  if (!z.guid().safeParse(meetingId).success) return { error: "That meeting wasn't found." };
  if (!isConfigured()) return { error: "AI extraction isn't set up yet. Your notes are saved." };

  const meeting = await getMeeting(meetingId);
  if (!meeting) return { error: "That meeting wasn't found." };

  const supabase = await createClient();
  const { data: people, error: peopleError } = await supabase.from("people").select("id, full_name, kind, affiliation, app_role").eq("is_active", true);
  if (peopleError) return { error: "Extraction didn't start. Your notes are saved. Try again." };
  const present = new Set(meeting.meeting_participants.map((p) => p.person_id));

  const model = modelName();
  const result = await extractWithGemini(userPrompt({
    title: meeting.title,
    meetingDate: meeting.meeting_date,
    participants: people.filter((p) => present.has(p.id)),
    notes: meeting.raw_notes,
  }), model);

  const items = result.ok
    ? result.items.map((item) => checkItem(item, meeting.raw_notes, meeting.meeting_date, people))
    : [];
  const { error } = await supabase.rpc("record_extraction", {
    p_meeting_id: meetingId,
    p_notes_snapshot: meeting.raw_notes,
    p_provider: PROVIDER,
    p_model_name: model,
    p_prompt_version: PROMPT_VERSION,
    p_raw_output: result.raw,
    p_error_message: result.ok ? null : result.message,
    p_items: items,
  });
  revalidatePath(`/meetings/${meetingId}`);

  if (!result.ok) return { error: `${result.message} Your notes are saved. No suggestions were changed.` };
  if (error) {
    console.error("record_extraction failed", error.code);
    return {
      error: error.code === "40001"
        ? "The notes changed while the AI was reading them, so nothing was saved. Run it again."
        : "The suggestions couldn't be saved. Your notes are safe. Try again.",
    };
  }
  return { done: items.length === 0
    ? "The AI found no items in these notes."
    : `${items.length} ${items.length === 1 ? "suggestion" : "suggestions"} saved for review.` };
}
