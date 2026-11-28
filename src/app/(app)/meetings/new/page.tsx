import type { Metadata } from "next";
import { NoPermission } from "@/components/no-permission";
import { isConfigured } from "@/lib/extraction/gemini";
import { listPeople } from "@/lib/meetings/queries";
import { isStaff, requireViewer } from "@/lib/viewer";
import { MeetingForm } from "../meeting-form";

// The AI draft of discussion points runs as an action on this page.
export const maxDuration = 60;

export const metadata: Metadata = { title: "New meeting | Execution Desk" };

export default async function NewMeetingPage() {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const people = await listPeople();

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">New meeting</h1>
      <MeetingForm aiConfigured={isConfigured()} meetingId={null} people={people} cancelHref="/meetings"
        initial={{ title: "", meetingDate: "", category: "", participantIds: [], discussionPoints: "", followUpRequirements: "", rawNotes: "" }} />
    </div>
  );
}
