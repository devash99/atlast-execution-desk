import type { Metadata } from "next";
import Link from "next/link";
import { NoPermission } from "@/components/no-permission";
import { formatDate, formatDateTime } from "@/lib/dates";
import { loadLastReminderRun, loadSources, loadUnreviewed } from "@/lib/overview/queries";
import { isStale } from "@/lib/reminders/rules";
import {
  daysBetween, dependencyChain, externalFollowUps, founderQueue, sourceContext, taskViews, unverified, type ChainStep,
} from "@/lib/overview/rules";
import { loadTracker } from "@/lib/tasks/queries";
import { linkState, STATUS_NAME, todayInIndia, type Task } from "@/lib/tasks/rules";
import { isStaff, requireViewer } from "@/lib/viewer";
import { FounderQueue, type Request, type Step } from "./founder-queue";

export const metadata: Metadata = { title: "Overview | Execution Desk" };

type Row = { id: string; href: string; title: string; detail: string; urgent?: boolean };

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function View({ title, rows, empty, more, open = false }: { title: string; rows: Row[]; empty: string; more?: { href: string; label: string }; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
        <h2 className="text-base">{title} <span className="ml-1">{rows.length}</span></h2>
        <svg aria-hidden width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="1.8" className="flex-none group-open:rotate-180"><path d="M1 1.5l5 5 5-5" /></svg>
      </summary>
      <div className="pb-2">
        {rows.length === 0 ? <p className="pb-2 text-[15px] text-muted">{empty}</p> : (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="border-t border-line first:border-t-0">
                <Link href={row.href} className="block rounded-md py-2.5 hover:underline">
                  <span className="block break-words text-[15px] font-semibold leading-snug">{row.title}</span>
                  <span className={`mt-0.5 block break-words text-sm ${row.urgent ? "font-semibold text-danger" : "text-muted"}`}>{row.detail}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {more && rows.length > 0 && <Link href={more.href} className="link mt-1 inline-flex min-h-11 items-center text-sm">{more.label}</Link>}
      </div>
    </details>
  );
}

export default async function OverviewPage() {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const [data, items, lastRun] = await Promise.all([loadTracker(), loadUnreviewed(), loadLastReminderRun()]);
  const today = todayInIndia();
  const isFounder = viewer.role === "admin";

  const person = new Map(data.people.map((p) => [p.id, p]));
  const name = (id: string | null) => (id ? person.get(id)?.name ?? null : null);
  const owner = (id: string | null) => {
    const p = id ? person.get(id) : undefined;
    return p ? (p.external ? `${p.name} (${p.affiliation})` : p.name) : "No owner";
  };
  const meetings = new Map(data.meetings.map((m) => [m.id, m]));
  const byTask = new Map(data.tasks.map((t) => [t.id, t]));
  const href = (id: string) => `/tracker?state=all&task=${id}`;
  const dueText = (t: Task) => (t.due_date ? `due ${formatDate(t.due_date)}` : "no due date");

  const queue = founderQueue(data.tasks, data.links);
  const sources = await loadSources(
    queue.map((t) => t.extracted_item_id).filter((id): id is string => id !== null),
    queue.map((t) => t.source_meeting_id).filter((id): id is string => id !== null),
  );

  const stepDetail = (step: ChainStep) => {
    const who = name(step.ownerId) ?? (step.taskId ? "No owner" : "Outside the tracker");
    if (step.state === "done") return `${who}, done`;
    if (step.state === "cancelled") return `${who}, cancelled`;
    if (step.state === "current") return `${who}, ${isFounder ? "your response needed" : "founder response needed"}`;
    return step.status ? `${who}, ${STATUS_NAME[step.status].toLowerCase()}` : who;
  };

  const requests: Request[] = queue.map((t) => {
    const meeting = t.source_meeting_id ? meetings.get(t.source_meeting_id) : undefined;
    const quote = t.extracted_item_id ? sources.quotes.get(t.extracted_item_id) : undefined;
    const context = quote && meeting ? sourceContext(sources.notes.get(meeting.id) ?? "", quote) : null;
    return {
      id: t.id, title: t.title, type: t.attention_type as Request["type"], reason: t.attention_reason ?? "",
      facts: `Task: ${owner(t.owner_id)}, ${STATUS_NAME[t.status].toLowerCase()}, ${dueText(t)}`,
      steps: dependencyChain(t, data.tasks, data.links).map((s): Step => ({ id: s.id, label: s.label, state: s.state, detail: stepDetail(s) })),
      source: quote && meeting ? {
        quote, before: context?.before ?? "", after: context?.after ?? "",
        meeting: `${meeting.title}, ${formatDate(meeting.meeting_date)}`, meetingId: meeting.id,
      } : null,
      meetingId: meeting?.id ?? null,
    };
  });

  const views = taskViews(data.tasks, today);
  const followUps = externalFollowUps(data.followUps, today);
  const unsettled = unverified(items, new Map(data.meetings.map((m) => [m.id, m.meeting_date])), today);
  const otherUnreviewed = items.length - unsettled.length;

  const overdueRows: Row[] = views.overdue.map((t) => ({
    id: t.id, href: href(t.id), title: t.title, urgent: true,
    detail: `${owner(t.owner_id)}, ${days(daysBetween(t.due_date!, today))} late${t.status === "pending" ? "" : `, ${STATUS_NAME[t.status].toLowerCase()}`}`,
  }));
  const blockedRows: Row[] = views.blocked.map((t) => {
    // links still holding it up: unfinished or cancelled work, or something outside the tracker
    const waiting = data.links
      .filter((l) => l.task_id === t.id && ["waiting", "cancelled"].includes(linkState(l, byTask)))
      .map((l) => l.external_description ?? byTask.get(l.depends_on_task_id!)?.title ?? "another task");
    const why = t.blocked_reason ?? (waiting.length ? `Waits for: ${waiting.join("; ")}` : "Ready to unblock");
    return { id: t.id, href: href(t.id), title: t.title, detail: `${owner(t.owner_id)}. ${why}` };
  });
  const soonRows: Row[] = views.dueSoon.map((t) => {
    const n = daysBetween(today, t.due_date!);
    return { id: t.id, href: href(t.id), title: t.title, detail: `${owner(t.owner_id)}, due ${n === 0 ? "today" : n === 1 ? "tomorrow" : formatDate(t.due_date!)}` };
  });
  const followRows: Row[] = followUps.map((f) => ({
    id: f.id, urgent: f.urgent,
    href: f.task_id ? href(f.task_id) : "/meetings",
    title: `${owner(f.stakeholder_id)}: ${f.description}`,
    detail: `${f.due_date ? (f.due_date < today ? `Was due ${formatDate(f.due_date)}` : f.due_date === today ? "Follow up today" : `Follow up on ${formatDate(f.due_date)}`) : "No date"}. ${name(f.assigned_to) ? `${name(f.assigned_to)} follows up` : "Nobody assigned to follow up"}.`,
  }));
  const unverifiedRows: Row[] = unsettled.map((i) => ({
    id: i.id, href: `/review/${i.meeting_id}`, title: i.description,
    detail: `${i.review_status === "needs_clarification" ? `Needs clarification${i.review_note ? `: ${i.review_note.replace(/[.?!]?$/, (end) => end || ".")}` : "."}` : "Waiting for review."} Meeting ${i.age === 0 ? "today" : `${days(i.age)} ago`}.`,
  }));

  return (
    <div className="-mx-5 -my-8 grid min-h-[calc(100dvh-118px)] sm:-mx-8 lg:grid-cols-[minmax(0,1.75fr)_minmax(330px,1fr)]">
      <div className="px-5 py-7 sm:px-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-[28px] font-bold tracking-tight">Needs founder <span className="ml-1">{requests.length}</span></h1>
          <p className="text-sm text-muted">{formatDate(today)}, India time</p>
          <FounderQueue requests={requests} isFounder={isFounder} />
        </div>
      </div>

      <aside aria-label="Other views" className="border-t border-line bg-side px-5 py-5 sm:px-8 lg:border-l lg:border-t-0 lg:px-6">
        <div className="border-t border-line">
          <View title="Overdue" rows={overdueRows} open empty="No unfinished task is past its due date." more={{ href: "/tracker?show=overdue", label: "See these in the Tracker" }} />
          <View title="Blocked" rows={blockedRows} empty="No task is marked Blocked." more={{ href: "/tracker?show=blocked", label: "See these in the Tracker" }} />
          <View title="Due soon" rows={soonRows} empty="Nothing is due today or in the next three days." more={{ href: "/tracker?show=due_soon", label: "See these in the Tracker" }} />
          <View title="External follow-ups" rows={followRows} empty="No follow-up with an outside contact is open." more={{ href: "/follow-ups", label: "See all follow-ups" }} />
          <View title="Unverified commitments" rows={unverifiedRows} empty="No possible action is waiting for review or clarification." />
        </div>
        {otherUnreviewed > 0 && (
          <p className="mt-3 text-sm text-muted">
            {otherUnreviewed} other {otherUnreviewed === 1 ? "item is" : "items are"} waiting in <Link href="/review" className="link">Review</Link>.
          </p>
        )}
        <Link href="/tracker" className="link mt-4 inline-flex min-h-11 items-center">{views.pendingCount} pending {views.pendingCount === 1 ? "action" : "actions"}</Link>
        <p className="mt-4 text-sm text-muted">
          {lastRun
            ? `Reminders last ran ${formatDateTime(lastRun)} IST.${isStale(lastRun) ? " The list may be out of date." : ""}`
            : "Daily reminders have not run yet."}{" "}
          <Link href="/follow-ups?tab=reminders" className="link">Open reminders</Link>
        </p>
      </aside>
    </div>
  );
}
