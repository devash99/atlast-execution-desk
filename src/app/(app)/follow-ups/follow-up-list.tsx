import Link from "next/link";
import { Chip } from "@/components/tasks/chips";
import { formatDate } from "@/lib/dates";
import { filterFollowUps, type FollowUpFilters } from "@/lib/reminders/rules";
import type { TrackerData } from "@/lib/tasks/queries";
import { addDays, isOpen, STATUS_NAME } from "@/lib/tasks/rules";

export function FollowUpList({ data, filters, today }: { data: TrackerData; filters: FollowUpFilters; today: string }) {
  const shown = filterFollowUps(data.followUps, filters);
  const people = new Map(data.people.map((p) => [p.id, p]));
  const tasks = new Map(data.tasks.map((t) => [t.id, t]));
  const contacts = data.people.filter((p) => data.followUps.some((f) => f.stakeholder_id === p.id));
  const filtered = filters.state !== "open" || filters.contact !== "";
  return (
    <>
      <p className="mt-5 max-w-2xl text-body">
        Things to chase with people outside the team. To add, change or close one, open its task.
      </p>
      <form key={`${filters.state}-${filters.contact}`} action="/follow-ups" className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto] lg:max-w-3xl">
        <div>
          <label className="label" htmlFor="u-state">Follow-ups</label>
          <select id="u-state" name="state" className="field" defaultValue={filters.state}>
            <option value="open">Open</option><option value="closed">Done or not needed</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="u-contact">Outside contact</label>
          <select id="u-contact" name="contact" className="field" defaultValue={filters.contact}>
            <option value="">All contacts</option>
            {contacts.map((p) => <option key={p.id} value={p.id}>{p.name}{p.affiliation ? ` (${p.affiliation})` : ""}</option>)}
          </select>
        </div>
        <button className="btn btn-quiet">Apply filters</button>
      </form>
      {filtered && <p className="mt-3 text-[15px]">Showing {shown.length} of {data.followUps.length}. <Link href="/follow-ups" className="link">Clear filters</Link></p>}

      {shown.length === 0 ? (
        <p className="mt-6 border-t border-line pt-5 text-body">{filtered ? "No follow-ups match these filters." : "No open follow-ups. Add one from a task in the Tracker."}</p>
      ) : (
        <ul className="mt-5 overflow-hidden rounded-[10px] border border-line bg-surface">
          {shown.map((f) => {
            const contact = people.get(f.stakeholder_id ?? "");
            const chaser = people.get(f.assigned_to ?? "");
            const task = f.task_id ? tasks.get(f.task_id) : undefined;
            const open = f.status === "open";
            return (
              <li key={f.id} className="grid gap-x-6 gap-y-2 border-b border-line px-4 py-4 last:border-b-0 sm:px-5 md:grid-cols-[minmax(0,1fr)_200px]">
                <div className="min-w-0">
                  <p className="break-words font-bold">{f.description}</p>
                  <p className="mt-0.5 text-[15px]">
                    With {contact?.name ?? "no contact recorded"}{contact?.affiliation ? ` (${contact.affiliation})` : ""}.{" "}
                    {chaser ? `${chaser.name} follows up.` : "Nobody is assigned to follow up."}
                  </p>
                  {!open && <p className="text-sm text-muted">{f.status === "done" ? "Done" : "Not needed"}{f.outcome_note ? `. ${f.outcome_note}` : ""}</p>}
                  {task && (
                    <p className="mt-1 break-words text-[15px]">
                      <Link href={`/tracker?state=all&task=${task.id}`} className="link">Open task</Link>
                      <span className="text-muted">: {task.title} ({STATUS_NAME[task.status].toLowerCase()})</span>
                    </p>
                  )}
                </div>
                <div className="md:text-right">
                  <p className="text-[15px]">{f.due_date ? formatDate(f.due_date) : <span className="text-muted">No date, so no reminder</span>}</p>
                  <p className="mt-1 flex flex-wrap gap-1.5 md:justify-end">
                    {open && f.due_date && f.due_date < today && <Chip tone="alert">Overdue</Chip>}
                    {open && f.due_date && f.due_date >= today && f.due_date <= addDays(today, 3) && <Chip tone="warn">Due soon</Chip>}
                    {open && task && !isOpen(task) && <Chip tone="warn">Task closed: check this</Chip>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
