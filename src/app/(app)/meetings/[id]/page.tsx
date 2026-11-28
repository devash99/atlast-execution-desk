import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoPermission } from "@/components/no-permission";
import { formatDate } from "@/lib/dates";
import { isConfigured } from "@/lib/extraction/gemini";
import { TASK_STATUS_LABEL } from "@/lib/extraction/labels";
import { runOutdated } from "@/lib/extraction/outdated";
import { getMeeting, latestRun, listPeople, listSuggestions } from "@/lib/meetings/queries";
import { listOutcomes } from "@/lib/review/queries";
import { isStaff, requireViewer } from "@/lib/viewer";
import { ExtractPanel } from "../extract-panel";
import { OutdatedNotice } from "../outdated-notice";
import { Suggestions } from "../suggestions";

// Extraction runs as an action on this page and can take most of a minute.
export const maxDuration = 60;

export const metadata: Metadata = { title: "Meeting | Execution Desk" };

export default async function MeetingPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }>;
}) {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const meeting = await getMeeting(id);
  if (!meeting) notFound();
  const [people, suggestions, outcomes, run] = await Promise.all([
    listPeople(), listSuggestions(meeting.id), listOutcomes(meeting.id), latestRun(meeting.id),
  ]);
  const waiting = suggestions.filter((s) => s.review_status === "pending_review" || s.review_status === "needs_clarification").length;
  const nameById = new Map(people.map((p) => [p.id, p.name]));
  const present = new Set(meeting.meeting_participants.map((p) => p.person_id));
  const names = people.filter((p) => present.has(p.id))
    .map((p) => (p.affiliation ? `${p.name} (${p.affiliation})` : p.name));

  const section = (title: string, text: string | null) => (
    <div>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <p className="mt-1 whitespace-pre-wrap text-[15px] text-body">{text ?? "Not recorded"}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl">
      {saved === "1" && <p role="status" className="notice-ok mb-6">Meeting saved.</p>}
      <Link href="/meetings" className="link text-[15px]">All meetings</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{meeting.title}</h1>
          <p className="mt-1 text-body">{formatDate(meeting.meeting_date)}, {meeting.category}</p>
        </div>
        <Link href={`/meetings/${meeting.id}/edit`} className="btn btn-quiet">Edit meeting</Link>
      </div>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(260px,1fr)]">
        <section aria-labelledby="notes-heading" className="rounded-lg border border-line bg-surface p-6">
          <h2 id="notes-heading" className="text-lg font-bold">Notes</h2>
          <div className="mt-3 max-w-[70ch] whitespace-pre-wrap break-words text-[16px] leading-7">{meeting.raw_notes}</div>
        </section>
        <div className="space-y-6">
          {section("Participants", names.join("\n") || null)}
          {section("Key discussion points", meeting.discussion_points)}
          {section("Follow-up requirements", meeting.follow_up_requirements)}
        </div>
      </div>
      {(outcomes.tasks.length > 0 || outcomes.decisions.length > 0) && (
        <section aria-labelledby="outcomes-heading" className="mt-10">
          <h2 id="outcomes-heading" className="text-2xl font-bold tracking-tight">Outcomes</h2>
          {outcomes.decisions.length > 0 && (
            <>
              <h3 className="mt-4 text-[17px] font-bold">Decisions</h3>
              <ul className="mt-2 border-t border-line">
                {outcomes.decisions.map((d) => (
                  <li key={d.id} className="border-b border-line py-3">
                    {d.description}{d.status !== "active" && <span className="text-muted"> ({d.status === "superseded" ? "replaced by a later decision" : d.status})</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {outcomes.tasks.length > 0 && (
            <>
              <h3 className="mt-6 text-[17px] font-bold">Tasks</h3>
              <ul className="mt-2 border-t border-line">
                {outcomes.tasks.map((t) => (
                  <li key={t.id} className="border-b border-line py-3">
                    <p className="font-semibold"><Link href={`/tracker?state=all&task=${t.id}`} className="link">{t.title}</Link></p>
                    <p className="text-[15px] text-muted">
                      {t.owner ?? "No owner"}, {t.due ? `due ${formatDate(t.due)}` : "no due date"}, {TASK_STATUS_LABEL[t.status] ?? t.status}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <section aria-labelledby="suggestions-heading" className="mt-10">
        <h2 id="suggestions-heading" className="text-2xl font-bold tracking-tight">Suggestions</h2>
        <p className="mt-2 text-body">Suggestions aren&apos;t tasks until a person approves them.</p>
        {run && runOutdated(run, meeting.raw_notes) && <OutdatedNotice completedAt={run.completed_at} />}
        <p className="mt-4">
          <Link href={`/review/${meeting.id}`} className="btn btn-primary">
            {waiting > 0 ? `Review ${waiting} ${waiting === 1 ? "item" : "items"}` : "Open review or add an item"}
          </Link>
        </p>
        <div className="mt-6">
          <ExtractPanel meetingId={meeting.id} hasSuggestions={suggestions.length > 0} configured={isConfigured()} />
        </div>
        {suggestions.length > 0 && <Suggestions items={suggestions} names={nameById} />}
      </section>
    </div>
  );
}
