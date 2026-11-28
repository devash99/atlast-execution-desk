import { z } from "zod";

export const ITEM_TYPES = ["action", "decision", "suggestion", "open_question"] as const;

/** Flags the AI may suggest. Every other flag is worked out by the app. */
export const AI_FLAGS = [
  "external_commitment", "conditional", "tentative", "founder_approval_suggested",
  "founder_decision_suggested", "changes_earlier_decision",
] as const;

const words = z.string().max(600).nullable();

// There is deliberately no due-date field: the app works out dates from the wording.
export const AiItem = z.object({
  item_type: z.enum(ITEM_TYPES),
  description: z.string().trim().min(1).max(500),
  quote: z.string().min(1).max(1500),
  owner_text: words,
  deadline_text: words,
  priority: z.enum(["High", "Medium", "Low"]).nullable(),
  dependency_text: words,
  follow_up_text: words,
  flags: z.array(z.enum(AI_FLAGS)).max(AI_FLAGS.length),
});

export const AiResponse = z.object({ items: z.array(AiItem).max(60) });
export type AiItem = z.infer<typeof AiItem>;
