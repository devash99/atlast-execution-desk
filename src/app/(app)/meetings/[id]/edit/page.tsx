import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoPermission } from "@/components/no-permission";
import { isConfigured } from "@/lib/extraction/gemini";
import { getMeeting, listPeople } from "@/lib/meetings/queries";
import { isStaff, requireViewer } from "@/lib/viewer";
import { MeetingForm } from "../../meeting-form";

// The AI draft of discussion points runs as an action on this page.
export const maxDuration = 60;

export const metadata: Metadata = { title: "Edit meeting | Execution Desk" };

export default async function EditMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const { id } = await params;
  const meeting = await getMeeting(id);
  if (!meeting) notFound();
  const people = await listPeople();

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Edit meeting</h1>
      <MeetingForm aiConfigured={isConfigured()} meetingId={meeting.id} people={people} cancelHref={`/meetings/${meeting.id}`}
        initial={{
          title: meeting.title, meetingDate: meeting.meeting_date, category: meeting.category,
          participantIds: meeting.meeting_participants.map((p) => p.person_id),
          discussionPoints: meeting.discussion_points ?? "",
          followUpRequirements: meeting.follow_up_requirements ?? "",
          rawNotes: meeting.raw_notes,
        }} />
    </div>
  );
}
