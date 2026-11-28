import type { Metadata } from "next";
import { loadMyTasks } from "@/lib/tasks/queries";
import { isOpen, isOverdue, todayInIndia } from "@/lib/tasks/rules";
import { requireViewer } from "@/lib/viewer";
import { MyTaskCard } from "./my-task-card";

export const metadata: Metadata = { title: "My Tasks | Execution Desk" };

export default async function MyTasksPage() {
  await requireViewer();
  const tasks = await loadMyTasks();
  const today = todayInIndia();
  const open = tasks.filter(isOpen);
  const closed = tasks.filter((t) => !isOpen(t));
  const overdue = open.filter((t) => isOverdue(t, today)).length;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight">My Tasks</h1>
      <p className="mt-2 text-body">
        {open.length === 0 ? "You have no open tasks." : `${open.length} open${overdue ? `, ${overdue} overdue` : ""}.`}
      </p>
      <div className="mt-6 space-y-4">
        {open.map((t) => <MyTaskCard key={t.id} task={t} today={today} />)}
      </div>
      {closed.length > 0 && (
        <details className="mt-8">
          <summary className="min-h-11 cursor-pointer py-2 text-[16px] font-bold">Closed ({closed.length})</summary>
          <div className="mt-2 space-y-4">{closed.map((t) => <MyTaskCard key={t.id} task={t} today={today} />)}</div>
        </details>
      )}
    </div>
  );
}
