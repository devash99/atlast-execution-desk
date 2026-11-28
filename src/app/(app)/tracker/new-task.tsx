"use client";

import { useRouter } from "next/navigation";
import { Outcome, useTaskAction } from "@/components/tasks/use-task-action";
import { TaskForm, type PanelPerson } from "./task-form";

export function NewTask({ people, baseQuery }: { people: PanelPerson[]; baseQuery: string }) {
  const action = useTaskAction();
  const router = useRouter();
  return (
    <div className="pt-5">
      <h2 className="text-xl font-bold">Add a task by hand</h2>
      <p className="mt-1 mb-5 text-body">It has no meeting source, so it is labelled Manual. For work agreed in a meeting, add it through Review instead.</p>
      <TaskForm task={null} people={people} action={action}
        onCreated={(id) => router.replace(`/tracker?${new URLSearchParams([...new URLSearchParams(baseQuery), ["task", id]])}`, { scroll: false })} />
      <Outcome result={action.result} />
    </div>
  );
}
