import { z } from "zod";
import { ITEM_TYPES } from "../extraction/schema";
import { plainNewlines } from "./quote";

// Checked on the server before anything reaches the database, which checks again.
const id = z.guid();
const maybeId = id.nullable();
const date = z.iso.date().nullable();
const description = z.string().trim().min(1, "Write a description.").max(500, "Keep the description under 500 characters.");
const quote = z.string().transform(plainNewlines).pipe(z.string().min(1).max(1500, "Select up to 1,500 characters from the notes."));

export const EditInput = z.object({
  item_type: z.enum(ITEM_TYPES),
  description,
  owner_person_id: maybeId,
  due_date: date,
  priority: z.enum(["High", "Medium", "Low"]).nullable(),
  source_evidence: quote.nullable(),
});

export const ApprovalInput = EditInput.extend({
  confirmed: z.array(z.enum(["no_owner", "no_date", "derived_date", "no_follow_up", "no_chaser"])).max(5),
  depends_on: z.array(id).max(20),
  external_dependency: z.string().max(600, "Keep the outside dependency under 600 characters.").nullable(),
  follow_up: z.object({
    stakeholder_id: maybeId, assigned_to: maybeId, due_date: date,
    description: z.string().max(600, "Keep the follow-up under 600 characters."),
  }).nullable(),
  founder_attention: z.object({
    type: z.enum(["decision", "approval", "action"]),
    reason: z.string().max(600, "Keep what the founder needs to do under 600 characters."),
  }).nullable(),
  supersedes_decision_id: maybeId,
});

export const StatusInput = z.object({
  status: z.enum(["pending_review", "needs_clarification", "rejected"]),
  note: z.string().max(600, "Keep the note under 600 characters."),
});

export const SplitInput = z.array(z.object({ description, owner_person_id: maybeId }))
  .min(2, "Split into two to six items.").max(6, "Split into two to six items.");

export const ManualInput = z.object({ quote, item_type: z.enum(ITEM_TYPES), description });
