import { z } from "zod";

// Must match the category check in the database schema.
export const CATEGORIES = [
  "Engineering", "Supplier and procurement", "Mentor and incubator",
  "Certification and safety", "Outreach", "Internal",
] as const;

export const NOTES_LIMIT = 30000;

/** Counts characters the same way the database does (code points, not UTF-16 units). */
export const characterCount = (text: string) => [...text].length;

/**
 * Browsers send textarea line breaks as CRLF. Line endings are made consistent so that
 * quote positions stay stable. Nothing else in the notes is changed: no trimming.
 */
export const normaliseLineBreaks = (text: string) => text.replace(/\r\n?/g, "\n");

const isRealDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

const optionalText = z.string().transform(normaliseLineBreaks)
  .pipe(z.string().max(5000, "Keep this under 5,000 characters."))
  .transform((text) => (text.trim() === "" ? null : text));

export const MeetingInput = z.object({
  title: z.string().trim().min(1, "Enter a meeting title.").max(200, "Keep the title under 200 characters."),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the meeting date.").refine(isRealDate, "Choose a real date."),
  category: z.enum(CATEGORIES, { error: "Choose a category." }),
  participantIds: z.array(z.guid()).min(1, "Choose at least one participant."),
  discussionPoints: optionalText,
  followUpRequirements: optionalText,
  rawNotes: z.string().transform(normaliseLineBreaks)
    .refine((text) => text.trim() !== "", "Add the meeting notes.")
    .refine((text) => characterCount(text) <= NOTES_LIMIT, "Notes can be up to 30,000 characters. Split a longer meeting into two."),
});

export type MeetingFormValues = {
  title: string; meetingDate: string; category: string; participantIds: string[];
  discussionPoints: string; followUpRequirements: string; rawNotes: string;
};

export function readMeetingForm(formData: FormData): MeetingFormValues {
  const text = (name: string) => String(formData.get(name) ?? "");
  return {
    title: text("title"),
    meetingDate: text("meetingDate"),
    category: text("category"),
    participantIds: formData.getAll("participantIds").map(String),
    discussionPoints: text("discussionPoints"),
    followUpRequirements: text("followUpRequirements"),
    rawNotes: text("rawNotes"),
  };
}
