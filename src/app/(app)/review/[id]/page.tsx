import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoPermission } from "@/components/no-permission";
import { formatDate } from "@/lib/dates";
import { runOutdated } from "@/lib/extraction/outdated";
import { getMeeting, latestRun, listPeople } from "@/lib/meetings/queries";
import { listActiveDecisions, listReviewItems, listWaitableTasks } from "@/lib/review/queries";
import { isStaff, requireViewer } from "@/lib/viewer";
import { OutdatedNotice } from "../../meetings/outdated-notice";
import { Workspace } from "./workspace";

export const metadata: Metadata = { title: "Review meeting | Execution Desk" };

export default async function ReviewMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const { id } = await params;
  const meeting = await getMeeting(id);
  if (!meeting) notFound();
  const [items, people, tasks, decisions, run] = await Promise.all([
    listReviewItems(meeting.id), listPeople(), listWaitableTasks(), listActiveDecisions(), latestRun(meeting.id),
  ]);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/review" className="link text-[15px]">All reviews</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{meeting.title}</h1>
          <p className="mt-1 text-body">{formatDate(meeting.meeting_date)}</p>
        </div>
        <Link href={`/meetings/${meeting.id}`} className="btn btn-quiet">Open meeting</Link>
      </div>
      {run && runOutdated(run, meeting.raw_notes) && <OutdatedNotice completedAt={run.completed_at} />}
      <Workspace meetingId={meeting.id} notes={meeting.raw_notes} items={items} people={people} tasks={tasks} decisions={decisions} />
    </div>
  );
}
