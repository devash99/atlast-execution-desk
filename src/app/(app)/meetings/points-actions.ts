"use server";

import { askGemini, isConfigured } from "@/lib/extraction/gemini";
import { POINTS_PROMPT, PointsInput, PointsResponse, pointsSchema, pointsUserPrompt } from "@/lib/extraction/points";
import { isStaff, requireViewer } from "@/lib/viewer";

export type PointsDraft = { ok: true; points: string[] } | { ok: false; message: string };

/** Returns a draft only. Nothing is stored until a person saves the meeting. */
export async function draftDiscussionPoints(input: unknown): Promise<PointsDraft> {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return { ok: false, message: "Only the founder or coordinator can use this." };
  if (!isConfigured()) return { ok: false, message: "AI isn't set up. Type the discussion points yourself." };
  const parsed = PointsInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the notes and try again." };
  const reply = await askGemini({
    system: POINTS_PROMPT, prompt: pointsUserPrompt(parsed.data.title, parsed.data.notes),
    schema: pointsSchema(), check: PointsResponse,
  });
  return reply.ok
    ? { ok: true, points: reply.value.points }
    : { ok: false, message: `${reply.message} Nothing you typed has changed.` };
}
