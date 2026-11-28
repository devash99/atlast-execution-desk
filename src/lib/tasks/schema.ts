import { z } from "zod";

// Checked on the server before anything reaches the database, which checks again.
const id = z.guid("Choose from the list.");
const optionalId = z.union([id, z.literal("")]);
const optionalDate = z.union([z.iso.date("Enter a real date."), z.literal("")]);
const text = (max: number) => z.string().max(max, `Keep this under ${max.toLocaleString("en-IN")} characters.`);

export const StatusChange = z.object({
  status: z.enum(["pending", "in_progress", "blocked", "completed"]),
  note: text(1000),
  followups_reviewed: z.boolean(),
});
export const CancelInput = z.object({ reason: text(600), follow_ups: z.record(id, z.enum(["keep", "cancel"])) });
export const ReasonInput = text(600);
export const ResponseInput = text(1000);
export const TaskInput = z.object({
  title: z.string().trim().min(1, "Write a title.").max(500, "Keep the title under 500 characters."),
  description: text(2000),
  owner_id: optionalId,
  due_date: optionalDate,
  priority: z.enum(["", "High", "Medium", "Low"]),
  expected_updated_at: z.string().max(40).optional(),
});
export const DependencyInput = z.object({ depends_on: optionalId, external: text(600) });
export const FollowUpInput = z.object({ stakeholder_id: optionalId, assigned_to: optionalId, due_date: optionalDate, description: text(600) });
export const FollowUpStatus = z.object({ status: z.enum(["open", "done", "cancelled"]), note: text(600) });
export const AttentionInput = z.object({ type: z.enum(["decision", "approval", "action"]), reason: text(600) });
