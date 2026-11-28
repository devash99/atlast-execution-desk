import { z } from "zod";
import { createClient } from "../supabase/server";
import type { LogRow } from "./history";
import type { Dependency, FollowUp, Task } from "./rules";

// Plain reads with the signed-in user's token; row security decides what comes back.
// The API returns at most 1,000 rows per read, far above this prototype's size.

/** Everything the Tracker lists. Staff only: members get no rows from these tables. */
export async function loadTracker() {
  const supabase = await createClient();
  const [tasks, links, followUps, people, meetings] = await Promise.all([
    supabase.from("tasks").select("*").order("created_at"),
    supabase.from("task_dependencies").select("id, task_id, depends_on_task_id, external_description, resolved_at, resolved_by").order("created_at"),
    supabase.from("follow_ups").select("id, task_id, stakeholder_id, assigned_to, description, due_date, status, outcome_note").order("created_at"),
    supabase.from("people").select("id, full_name, affiliation, kind, is_active").order("full_name"),
    supabase.from("meetings").select("id, title, meeting_date").order("meeting_date"),
  ]);
  if (tasks.error || links.error || followUps.error || people.error || meetings.error) {
    throw new Error("The tracker could not be loaded.");
  }
  return {
    tasks: tasks.data as Task[],
    links: links.data as Dependency[],
    followUps: followUps.data as FollowUp[],
    // inactive people stay in the list so old records keep their names
    people: people.data.map((p) => ({
      id: p.id as string, name: p.full_name as string, active: p.is_active as boolean,
      external: p.kind === "external", affiliation: p.kind === "external" ? (p.affiliation as string | null) : null,
    })),
    meetings: meetings.data as { id: string; title: string; meeting_date: string }[],
  };
}

export type TrackerData = Awaited<ReturnType<typeof loadTracker>>;

/** The source sentence and the history of one task. */
export async function loadTaskDetail(task: Task, data: TrackerData) {
  const supabase = await createClient();
  const ids = [
    task.id, task.extracted_item_id,
    ...data.links.filter((l) => l.task_id === task.id).map((l) => l.id),
    ...data.followUps.filter((f) => f.task_id === task.id).map((f) => f.id),
  ].filter((id): id is string => z.guid().safeParse(id).success);

  const [source, logs] = await Promise.all([
    task.extracted_item_id
      ? supabase.from("extracted_items").select("source_evidence, evidence_verified, origin").eq("id", task.extracted_item_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from("activity_logs").select("id, actor_id, entity_type, entity_id, action, old_values, new_values, created_at")
      .in("entity_id", ids).order("created_at", { ascending: false }),
  ]);
  if (source.error || logs.error) throw new Error("Task details could not be loaded.");
  return {
    source: source.data as { source_evidence: string | null; evidence_verified: boolean; origin: string } | null,
    logs: logs.data as LogRow[],
  };
}

export type MyTask = {
  id: string; title: string; description: string | null; status: Task["status"]; due_date: string | null;
  deadline_text: string | null; priority: string | null; blocked_reason: string | null;
  founder_attention: boolean; attention_type: string | null; attention_reason: string | null; attention_response: string | null;
  completion_note: string | null; completed_at: string | null; cancel_reason: string | null;
  meeting_title: string | null; meeting_date: string | null; source_evidence: string | null; approved_by_name: string | null;
  waiting_on: { label: string | null; owner: string | null; done: boolean; cancelled: boolean }[];
};

/** A member's own tasks, through the one database function members may use to read work. */
export async function loadMyTasks() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_tasks");
  if (error) throw new Error("Your tasks could not be loaded.");
  return data as MyTask[];
}
