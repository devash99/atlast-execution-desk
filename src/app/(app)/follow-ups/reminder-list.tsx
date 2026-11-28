import Link from "next/link";
import { Chip } from "@/components/tasks/chips";
import { formatDate, formatDateTime } from "@/lib/dates";
import { filterReminders, involvesOutside, isStale, type Reminder, type ReminderFilters, type Run } from "@/lib/reminders/rules";
import type { TrackerData } from "@/lib/tasks/queries";
import { ReminderActions, RunNow } from "./controls";

const STATUS_LABEL = { open: "To handle", handled: "Handled", obsolete: "Out of date" } as const;

export function ReminderList({ data, reminders, runs, filters }: {
  data: TrackerData; reminders: Reminder[]; runs: { latest: Run | null; lastSuccess: string | null }; filters: ReminderFilters;
}) {
  const people = new Map(data.people.map((p) => [p.id, p]));
  const tasks = new Map(data.tasks.map((t) => [t.id, t]));
  const followUps = new Map(data.followUps.map((f) => [f.id, f]));
  const external = new Set(data.people.filter((p) => p.external).map((p) => p.id));
  const shown = filterReminders(reminders, filters, (r) => involvesOutside(r, tasks, external));
  const stale = isStale(runs.lastSuccess);
  const filtered = filters.status !== "open" || filters.kind !== "" || filters.outside;

  return (
    <>
      <p className="mt-5 max-w-2xl text-body">
        Draft messages for work that is overdue or due within three days. Nothing is sent: copy a message, send it yourself, then mark it as handled.
      </p>

      <section aria-label="Daily run" className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-[10px] border border-line bg-side px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-bold">{runs.lastSuccess ? `Last successful run: ${formatDateTime(runs.lastSuccess)} IST` : "Reminders have not run yet."}</p>
          <p className="text-[15px] text-body">Scheduled every day at 8:00 AM India time. Each list is as of the last run.</p>
          {runs.lastSuccess && stale && <p className="mt-2 notice-error">This list may be out of date: no run has succeeded since the last scheduled time. Select Run now.</p>}
          {runs.latest?.status === "failed" && runs.latest.completed_at && (
            <p className="mt-2 notice-error">The latest run, {formatDateTime(runs.latest.completed_at)} IST, failed. It changed no reminders.</p>
          )}
        </div>
        <RunNow />
      </section>

      <form key={`${filters.status}-${filters.kind}-${filters.outside}`} action="/follow-ups" className="mt-4 grid items-end gap-3 sm:grid-cols-2 lg:max-w-4xl lg:grid-cols-[1fr_1fr_auto_auto]">
        <input type="hidden" name="tab" value="reminders" />
        <div>
          <label className="label" htmlFor="r-status">Reminders</label>
          <select id="r-status" name="status" className="field" defaultValue={filters.status}>
            {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="r-kind">Type</label>
          <select id="r-kind" name="kind" className="field" defaultValue={filters.kind}>
            <option value="">Overdue and due soon</option><option value="overdue">Overdue</option><option value="due_soon">Due soon</option>
          </select>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-[15px] font-semibold">
          <input type="checkbox" name="outside" value="1" className="check" defaultChecked={filters.outside} /> Outside contacts only
        </label>
        <button className="btn btn-quiet">Apply filters</button>
      </form>
      {filtered && <p className="mt-3 text-[15px]"><Link href="/follow-ups?tab=reminders" className="link">Clear filters</Link></p>}

      {shown.length === 0 ? (
        <p className="mt-6 border-t border-line pt-5 text-body">
          {filtered ? "No reminders match these filters." : runs.lastSuccess ? "No reminders to handle." : "Select Run now to build the first list."}
        </p>
      ) : (
        <ul className="mt-5 grid gap-3">
          {shown.map((r) => {
            const followUp = r.follow_up_id ? followUps.get(r.follow_up_id) : undefined;
            const taskId = r.task_id ?? followUp?.task_id ?? null;
            const title = followUp ? followUp.description : tasks.get(r.task_id ?? "")?.title ?? "Task";
            return (
              <li key={r.id} className="rounded-[10px] border border-line bg-surface px-4 py-4 sm:px-5">
                <p className="flex flex-wrap items-center gap-2 text-[15px]">
                  <Chip tone={r.kind === "overdue" ? "alert" : "warn"}>{r.kind === "overdue" ? "Overdue" : "Due soon"}</Chip>
                  <span>{followUp ? "Follow-up" : "Task"} dated {formatDate(r.target_due_date)}</span>
                  <span className="text-muted">{people.get(r.recipient_id ?? "")?.name ? `For ${people.get(r.recipient_id!)!.name}` : "No team member assigned"}</span>
                </p>
                <p className="mt-2 break-words font-bold">{title}</p>
                <p className="mt-2 max-w-3xl break-words rounded-md bg-side px-3 py-2 text-[15px]">{r.draft_message}</p>
                {r.status === "handled" && r.handled_at && (
                  <p className="mt-2 text-sm text-muted">Handled by {people.get(r.handled_by ?? "")?.name ?? "someone"} on {formatDateTime(r.handled_at)} IST</p>
                )}
                {taskId && <p className="mt-2 text-[15px]"><Link href={`/tracker?state=all&task=${taskId}`} className="link">Open task</Link></p>}
                {(r.status === "open" || r.status === "handled") && <ReminderActions key={r.status} id={r.id} status={r.status} message={r.draft_message} />}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
