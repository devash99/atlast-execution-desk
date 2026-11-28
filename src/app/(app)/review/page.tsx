import type { Metadata } from "next";
import Link from "next/link";
import { NoPermission } from "@/components/no-permission";
import { formatDate } from "@/lib/dates";
import { listReviewQueue } from "@/lib/review/queries";
import { isStaff, requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Review | Execution Desk" };

export default async function ReviewQueuePage() {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const queue = await listReviewQueue();

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">Review</h1>
      <p className="mt-2 text-body">Nothing becomes a task until a person approves it.</p>
      {queue.length === 0 ? (
        <p className="mt-8 border-t border-line pt-6 text-body">
          Nothing is waiting for review. Open a <Link href="/meetings" className="link">meeting</Link> to extract actions or add an item.
        </p>
      ) : (
        <ul className="mt-8 border-t border-line">
          {queue.map((m) => (
            <li key={m.id} className="border-b border-line">
              <Link href={`/review/${m.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4">
                <span><span className="block text-[17px] font-bold">{m.title}</span><span className="text-[15px] text-muted">{formatDate(m.date)}</span></span>
                <span className="text-[15px] font-semibold">
                  {[m.waiting && `${m.waiting} to review`, m.unclear && `${m.unclear} to clarify`].filter(Boolean).join(", ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
