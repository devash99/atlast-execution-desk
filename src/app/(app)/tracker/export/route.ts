import type { NextRequest } from "next/server";
import { toCsv } from "@/lib/tasks/csv";
import { loadTracker } from "@/lib/tasks/queries";
import { filterTasks, linkState, parseFilters, STATUS_NAME, todayInIndia } from "@/lib/tasks/rules";
import { getViewer, isStaff } from "@/lib/viewer";

/** The tasks currently filtered on the Tracker, as a CSV file. Founder and coordinator only. */
export async function GET(request: NextRequest) {
  const result = await getViewer();
  if (result.state !== "ok" || !isStaff(result.viewer.role)) {
    return new Response("You don't have access to this export.", { status: 403 });
  }
  const data = await loadTracker();
  const today = todayInIndia();
  const tasks = filterTasks(data.tasks, data.links, parseFilters(Object.fromEntries(request.nextUrl.searchParams)), today);

  const person = new Map(data.people.map((p) => [p.id, p.name]));
  const meeting = new Map(data.meetings.map((m) => [m.id, m]));
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  const rows = tasks.map((t) => {
    const source = t.source_meeting_id ? meeting.get(t.source_meeting_id) : undefined;
    return [
      t.title, person.get(t.owner_id ?? "") ?? "", STATUS_NAME[t.status], t.due_date ?? "", t.priority ?? "",
      data.links.filter((l) => l.task_id === t.id && ["waiting", "cancelled"].includes(linkState(l, byId)))
        .map((l) => l.external_description ?? byId.get(l.depends_on_task_id ?? "")?.title ?? "").join("; "),
      data.followUps.filter((f) => f.task_id === t.id && f.status === "open")
        .map((f) => `${person.get(f.stakeholder_id ?? "") ?? ""}${f.due_date ? ` on ${f.due_date}` : ""}: ${f.description}`).join("; "),
      t.founder_attention ? `${t.attention_type}: ${t.attention_reason}` : "",
      source?.title ?? "Manual", source?.meeting_date ?? "", t.id,
    ];
  });
  const header = ["Task", "Owner", "Status", "Due date", "Priority", "Waiting for", "Open follow-ups",
    "Needs founder", "Source", "Meeting date", "Task ID"];

  return new Response(toCsv([header, ...rows]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="execution-desk-tasks-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
