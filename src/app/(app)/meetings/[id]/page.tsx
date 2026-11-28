import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoPermission } from "@/components/no-permission";
import { formatDate } from "@/lib/dates";
import { isConfigured } from "@/lib/extraction/gemini";
import { getMeeting, listPeople, listSuggestions } from "@/lib/meetings/queries";
import { isStaff, requireViewer } from "@/lib/viewer";
import { ExtractPanel } from "../extract-panel";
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
  const [people, suggestions] = await Promise.all([listPeople(), listSuggestions(meeting.id)]);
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
      <section aria-labelledby="suggestions-heading" className="mt-10">
        <h2 id="suggestions-heading" className="text-2xl font-bold tracking-tight">Suggestions</h2>
        <p className="mt-2 text-body">Suggestions aren&apos;t tasks. Reviewing and approving them isn&apos;t built yet.</p>
        <div className="mt-6">
          <ExtractPanel meetingId={meeting.id} hasSuggestions={suggestions.length > 0} configured={isConfigured()} />
        </div>
        {suggestions.length > 0 && <Suggestions items={suggestions} names={nameById} />}
      </section>
    </div>
  );
}
