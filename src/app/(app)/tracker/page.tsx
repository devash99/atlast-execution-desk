import type { Metadata } from "next";
import Link from "next/link";
import { NoPermission } from "@/components/no-permission";
import { Chip, type Tone } from "@/components/tasks/chips";
import { formatDate } from "@/lib/dates";
import { describeLog } from "@/lib/tasks/history";
import { loadTaskDetail, loadTracker, type TrackerData } from "@/lib/tasks/queries";
import {
  filterQuery, filterTasks, isDueSoon, isOpen, isOverdue, linkState, needsClarification, parseFilters,
  readyToUnblock, SHOW_LABEL, STATUS_NAME, todayInIndia, type Task,
} from "@/lib/tasks/rules";
import { isStaff, requireViewer } from "@/lib/viewer";
import { Drawer } from "./drawer";
import { NewTask } from "./new-task";
import { TaskPanel, type PanelData } from "./task-panel";

export const metadata: Metadata = { title: "Tracker | Execution Desk" };

/** The warnings shown beside a task, in the list and in its panel. */
function chipsFor(task: Task, data: TrackerData, byId: Map<string, Task>, today: string) {
  const links = data.links.filter((l) => l.task_id === task.id);
  const openFollowUp = data.followUps.some((f) => f.task_id === task.id && f.status === "open");
  const chips: { text: string; tone: Tone }[] = [];
  if (isOverdue(task, today)) chips.push({ text: "Overdue", tone: "alert" });
  if (isDueSoon(task, today)) chips.push({ text: "Due soon", tone: "warn" });
  if (task.founder_attention) chips.push({ text: "Needs founder", tone: "warn" });
  if (readyToUnblock(task, links, byId)) chips.push({ text: "Ready to unblock", tone: "good" });
  if (isOpen(task) && links.some((l) => linkState(l, byId) === "cancelled")) chips.push({ text: "Waits on a cancelled task", tone: "alert" });
  if (needsClarification(task)) {
    chips.push({ text: !task.owner_id && !task.due_date ? "No owner or date" : !task.owner_id ? "No owner" : "No due date", tone: "plain" });
  }
  if (!isOpen(task) && openFollowUp) chips.push({ text: "Follow-up to check", tone: "warn" });
  return chips;
}

const inIndia = (iso: string) => new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata",
}).format(new Date(iso));

async function panelData(task: Task, data: TrackerData, byId: Map<string, Task>, today: string, isFounder: boolean, taskQuery: string): Promise<PanelData> {
  const detail = await loadTaskDetail(task, data);
  const name = (id: unknown) => data.people.find((p) => p.id === id)?.name ?? null;
  const meeting = data.meetings.find((m) => m.id === task.source_meeting_id);
  const history = detail.logs.map((log) => ({
    id: log.id,
    when: inIndia(log.created_at),
    who: name(log.actor_id) ?? "Changed directly in the database",
    lines: describeLog(log, { person: (id) => name(id) ?? "nobody", task: (id) => byId.get(String(id))?.title ?? "another task" }),
  })).filter((h) => h.lines.length > 0);

  return {
    task, isFounder, taskQuery, history,
    people: data.people,
    chips: chipsFor(task, data, byId, today),
    links: data.links.filter((l) => l.task_id === task.id).map((l) => {
      const other = l.depends_on_task_id ? byId.get(l.depends_on_task_id) : undefined;
      return {
        id: l.id, taskId: l.depends_on_task_id, label: l.external_description ?? other?.title ?? "Another task",
        owner: name(other?.owner_id), state: linkState(l, byId),
      };
    }),
    dependants: data.links.filter((l) => l.depends_on_task_id === task.id && !l.resolved_at)
      .map((l) => byId.get(l.task_id)).filter((t): t is Task => Boolean(t) && isOpen(t!)).map((t) => ({ id: t.id, title: t.title })),
    waitable: data.tasks.filter((t) => t.id !== task.id && isOpen(t)).map((t) => ({ id: t.id, title: t.title, owner: name(t.owner_id) })),
    followUps: data.followUps.filter((f) => f.task_id === task.id),
    source: meeting ? {
      quote: detail.source?.evidence_verified ? detail.source.source_evidence : null,
      meetingId: meeting.id, meetingTitle: meeting.title, meetingDate: meeting.meeting_date, approvedBy: name(task.approved_by),
    } : null,
    completedBy: name(task.completed_by),
  };
}

export default async function TrackerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const params = await searchParams;
  const filters = parseFilters(params);
  const data = await loadTracker();
  const today = todayInIndia();
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  const shown = filterTasks(data.tasks, data.links, filters, today);
  const personName = new Map(data.people.map((p) => [p.id, p.name]));
  const meetingTitle = new Map(data.meetings.map((m) => [m.id, m.title]));

  const base = filterQuery(filters).slice(1);
  const taskQuery = `${base}${base ? "&" : ""}task=`;
  const closeHref = `/tracker${filterQuery(filters)}`;
  const selected = typeof params.task === "string" ? byId.get(params.task) : undefined;
  const panel = selected ? await panelData(selected, data, byId, today, viewer.role === "admin", taskQuery) : null;
  const filtered = base !== "";
  const openCount = data.tasks.filter(isOpen).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Tracker</h1>
          <p className="mt-1 text-body">{openCount} open {openCount === 1 ? "task" : "tasks"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/tracker/export${filterQuery(filters)}`} className="btn btn-quiet">Export CSV</a>
          <Link href={`/tracker${filterQuery(filters, { new: "1" })}`} scroll={false} className="btn btn-primary">Add task</Link>
        </div>
      </div>

      <form key={base} action="/tracker" className="mt-6 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)_auto]">
        <div>
          <label className="label" htmlFor="f-q">Search titles</label>
          <input id="f-q" name="q" type="search" className="field" maxLength={100} defaultValue={filters.q} />
        </div>
        <div>
          <label className="label" htmlFor="f-state">Tasks</label>
          <select id="f-state" name="state" className="field" defaultValue={filters.state}>
            <option value="open">Open</option><option value="closed">Completed or cancelled</option><option value="all">All</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-show">Show only</label>
          <select id="f-show" name="show" className="field" defaultValue={filters.show}>
            <option value="">Everything</option>
            {Object.entries(SHOW_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-owner">Owner</label>
          <select id="f-owner" name="owner" className="field" defaultValue={filters.owner}>
            <option value="">Anyone</option><option value="none">No owner</option>
            {data.people.filter((p) => data.tasks.some((t) => t.owner_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-meeting">Source</label>
          <select id="f-meeting" name="meeting" className="field" defaultValue={filters.meeting}>
            <option value="">Any source</option>
            {data.meetings.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            <option value="manual">Manual</option>
          </select>
        </div>
        <button className="btn btn-quiet">Apply filters</button>
      </form>
      {filtered && (
        <p className="mt-3 text-[15px]">
          Showing {shown.length} of {data.tasks.length} tasks. <Link href="/tracker" className="link">Clear filters</Link>
        </p>
      )}

      {shown.length === 0 ? (
        <p className="mt-8 border-t border-line pt-6 text-body">
          {data.tasks.length === 0 ? "No tasks yet. Approve an action in Review, or add one by hand." : "No tasks match these filters."}
        </p>
      ) : (
        <ul className="mt-6 overflow-hidden rounded-[10px] border border-line bg-surface">
          {shown.map((t) => (
            <li key={t.id} className="border-b border-line last:border-b-0">
              <Link href={`/tracker?${taskQuery}${t.id}`} scroll={false} className="grid gap-x-6 gap-y-1 px-4 py-4 hover:bg-side sm:px-5 md:grid-cols-[minmax(0,1fr)_170px_150px]">
                <span className="min-w-0">
                  <span className="block break-words font-bold">{t.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{t.source_meeting_id ? meetingTitle.get(t.source_meeting_id) : "Manual"}{t.priority ? `, ${t.priority.toLowerCase()} priority` : ""}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">{chipsFor(t, data, byId, today).map((c) => <Chip key={c.text} tone={c.tone}>{c.text}</Chip>)}</span>
                </span>
                <span className="text-[15px]">{personName.get(t.owner_id ?? "") ?? <span className="text-muted">No owner</span>}<span className="block text-sm text-muted">{STATUS_NAME[t.status]}</span></span>
                <span className="text-[15px] md:text-right">{t.due_date ? formatDate(t.due_date) : <span className="text-muted">No due date</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {params.new === "1" && !panel && (
        <Drawer key="new" closeHref={closeHref} label="Add a task"><NewTask people={data.people} baseQuery={base} /></Drawer>
      )}
      {panel && (
        <Drawer key={panel.task.id} closeHref={closeHref} label="Task details"><TaskPanel data={panel} /></Drawer>
      )}
    </div>
  );
}
