import { createClient } from "../supabase/server";
import type { Reminder, Run } from "./rules";

/** Staff only, by row security. */
export async function loadReminders() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("reminders")
    .select("id, task_id, follow_up_id, kind, target_due_date, recipient_id, draft_message, status, handled_by, handled_at")
    .order("target_due_date");
  if (error) throw new Error("Reminders could not be loaded.");
  return data as Reminder[];
}

/** The latest run of any result, and when a run last succeeded. */
export async function loadRuns() {
  const supabase = await createClient();
  const runs = () => supabase.from("automation_runs").select("status, completed_at, error_message").eq("job_name", "daily_reminders");
  const [latest, success] = await Promise.all([
    runs().order("completed_at", { ascending: false }).limit(1),
    runs().eq("status", "succeeded").order("completed_at", { ascending: false }).limit(1),
  ]);
  if (latest.error || success.error) throw new Error("Reminders could not be loaded.");
  return {
    latest: (latest.data[0] as Run | undefined) ?? null,
    lastSuccess: (success.data[0]?.completed_at as string | undefined) ?? null,
  };
}
