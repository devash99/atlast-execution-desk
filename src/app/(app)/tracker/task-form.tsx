"use client";

import { useState } from "react";
import { saveTask } from "@/app/(app)/tasks/actions";
import type { TaskAction } from "@/components/tasks/use-task-action";
import type { Task } from "@/lib/tasks/rules";

export type PanelPerson = { id: string; name: string; active: boolean; external: boolean; affiliation: string | null };

export function PeopleOptions({ people }: { people: PanelPerson[] }) {
  const list = people.filter((p) => p.active);
  return (
    <>
      <optgroup label="Our team">{list.filter((p) => !p.external).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
      <optgroup label="Outside contacts">{list.filter((p) => p.external).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.affiliation})</option>)}</optgroup>
    </>
  );
}

/** The editable details of a task: new when `task` is null. */
export function TaskForm({ task, people, action: { act, pending }, onCreated }: {
  task: Task | null; people: PanelPerson[]; action: TaskAction; onCreated?: (id: string) => void;
}) {
  const [values, setValues] = useState({
    title: task?.title ?? "", description: task?.description ?? "", owner_id: task?.owner_id ?? "",
    due_date: task?.due_date ?? "", priority: task?.priority ?? "",
  });
  const set = (change: Partial<typeof values>) => setValues({ ...values, ...change });

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      act(() => saveTask(task?.id ?? null, { ...values, expected_updated_at: task?.updated_at }),
        (r) => { if (!task && r.id) onCreated?.(r.id); });
    }}>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="task-title">Title</label>
        <textarea id="task-title" className="field" rows={2} required maxLength={500} value={values.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor="task-owner">Owner</label>
        <select id="task-owner" className="field" value={values.owner_id} onChange={(e) => set({ owner_id: e.target.value })}>
          <option value="">No owner yet</option>
          <PeopleOptions people={people} />
        </select>
      </div>
      <div>
        <label className="label" htmlFor="task-due">Due date</label>
        <input id="task-due" type="date" className="field" value={values.due_date} onChange={(e) => set({ due_date: e.target.value })} />
        {values.due_date && (
          <button type="button" className="link mt-1 cursor-pointer text-sm" onClick={() => set({ due_date: "" })}>Clear date</button>
        )}
      </div>
      <div>
        <label className="label" htmlFor="task-priority">Priority</label>
        <select id="task-priority" className="field" value={values.priority} onChange={(e) => set({ priority: e.target.value })}>
          <option value="">Not set</option><option>High</option><option>Medium</option><option>Low</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="task-details">Details (optional)</label>
        <textarea id="task-details" className="field" rows={2} maxLength={2000} value={values.description} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <button className="btn btn-quiet justify-self-start" disabled={pending || !values.title.trim()}>
        {pending ? "Saving..." : task ? "Save changes" : "Create task"}
      </button>
    </form>
  );
}
