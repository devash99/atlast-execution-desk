import type { Metadata } from "next";
import Link from "next/link";
import { NoPermission } from "@/components/no-permission";
import { formatDate } from "@/lib/dates";
import { listMeetings } from "@/lib/meetings/queries";
import { isStaff, requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Meetings | Execution Desk" };

export default async function MeetingsPage() {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const meetings = await listMeetings();

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Meetings</h1>
        {meetings.length > 0 && <Link href="/meetings/new" className="btn btn-primary">New meeting</Link>}
      </div>
      {meetings.length === 0 ? (
        <div className="mt-8 rounded-lg border border-line bg-surface px-6 py-10">
          <h2 className="text-xl font-bold tracking-tight">No meetings yet</h2>
          <p className="mt-2 max-w-prose text-body">Add a meeting and its notes. This is where tracked work starts.</p>
          <Link href="/meetings/new" className="btn btn-primary mt-6">New meeting</Link>
        </div>
      ) : (
        <ul className="mt-6 border-t border-line">
          {meetings.map((m) => (
            <li key={m.id} className="border-b border-line">
              <Link href={`/meetings/${m.id}`} className="grid gap-1 px-2 py-4 hover:bg-side sm:grid-cols-[130px_1fr_auto] sm:items-baseline sm:gap-6">
                <span className="text-[15px] text-muted">{formatDate(m.meeting_date)}</span>
                <span className="text-[17px] font-semibold">{m.title}</span>
                <span className="text-[15px] text-muted">{m.category}, {m.meeting_participants.length} {m.meeting_participants.length === 1 ? "person" : "people"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
