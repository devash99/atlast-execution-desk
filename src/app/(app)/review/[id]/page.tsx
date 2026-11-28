import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoPermission } from "@/components/no-permission";
import { formatDate } from "@/lib/dates";
import { getMeeting, listPeople } from "@/lib/meetings/queries";
import { listActiveDecisions, listReviewItems, listWaitableTasks } from "@/lib/review/queries";
import { isStaff, requireViewer } from "@/lib/viewer";
import { Workspace } from "./workspace";

export const metadata: Metadata = { title: "Review meeting | Execution Desk" };

export default async function ReviewMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const { id } = await params;
  const meeting = await getMeeting(id);
  if (!meeting) notFound();
  const [items, people, tasks, decisions] = await Promise.all([
    listReviewItems(meeting.id), listPeople(), listWaitableTasks(), listActiveDecisions(),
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
      <Workspace meetingId={meeting.id} notes={meeting.raw_notes} items={items} people={people} tasks={tasks} decisions={decisions} />
    </div>
  );
}
