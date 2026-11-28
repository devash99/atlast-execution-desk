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

/**
 * The reply shape sent to Gemini: field names, types, allowed values and required fields only.
 * Gemini refused the schema with length and list limits ("too many states for serving", HTTP 400),
 * so those are left out here. AiResponse above still enforces all of them on every reply.
 */
const LIMITS = new Set(["$schema", "minLength", "maxLength", "minItems", "maxItems", "pattern", "format"]);

export function geminiSchema(shape: z.ZodType = AiResponse): unknown {
  // JSON.stringify drops a key when the replacer returns undefined. No field is named like a limit.
  return JSON.parse(JSON.stringify(z.toJSONSchema(shape), (key, value) => (LIMITS.has(key) ? undefined : value)));
}
