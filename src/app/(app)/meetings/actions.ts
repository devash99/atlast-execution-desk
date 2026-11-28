"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MeetingInput, readMeetingForm, type MeetingFormValues } from "@/lib/meetings/schema";
import { createClient } from "@/lib/supabase/server";
import { isStaff, requireViewer } from "@/lib/viewer";

export type MeetingFormState = {
  values: MeetingFormValues;
  message?: string;
  errors?: Partial<Record<keyof MeetingFormValues, string>>;
  attempt: number;
};

export async function saveMeeting(
  meetingId: string | null,
  previous: MeetingFormState,
  formData: FormData,
): Promise<MeetingFormState> {
  const values = readMeetingForm(formData);
  const fail = (message: string, errors?: MeetingFormState["errors"]) =>
    ({ values, message, errors, attempt: previous.attempt + 1 });

  // Server actions can be called directly, so the role is checked here as well as in the database.
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return fail("Not saved. Only the founder or coordinator can save meetings.");
  if (meetingId !== null && !z.guid().safeParse(meetingId).success) return fail("Not saved. That meeting wasn't found.");

  const parsed = MeetingInput.safeParse(values);
  if (!parsed.success) {
    const errors: MeetingFormState["errors"] = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as keyof MeetingFormValues] ??= issue.message;
    return fail("Not saved. Check the highlighted fields.", errors);
  }

  const supabase = await createClient();
  const input = parsed.data;
  const { data, error } = await supabase.rpc("save_meeting", {
    p_title: input.title,
    p_meeting_date: input.meetingDate,
    p_category: input.category,
    p_raw_notes: input.rawNotes,
    p_participant_ids: input.participantIds,
    p_discussion_points: input.discussionPoints,
    p_follow_up_requirements: input.followUpRequirements,
    p_meeting_id: meetingId,
  });
  if (error || typeof data !== "string") {
    console.error("save_meeting failed", error?.code);
    return fail("Not saved. Your text is still here, so you can try again.");
  }

  revalidatePath("/meetings");
  redirect(`/meetings/${data}?saved=1`);
}
