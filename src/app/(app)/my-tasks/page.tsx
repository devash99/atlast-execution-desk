import type { Metadata } from "next";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "My Tasks | Execution Desk" };

export default async function MyTasksPage() {
  await requireViewer();
  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight">My Tasks</h1>
      <p className="mt-2 text-body">This page is still being built. Your tasks aren&apos;t shown here yet.</p>
    </div>
  );
}
