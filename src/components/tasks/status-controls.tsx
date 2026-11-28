"use client";

import { useId, useState } from "react";
import { changeStatus } from "@/app/(app)/tasks/actions";
import type { TaskStatus } from "@/lib/tasks/rules";
import type { TaskAction } from "./use-task-action";

type Props = {
  task: { id: string; status: TaskStatus; blocked_reason: string | null };
  hasOpenLink: boolean;
  /** Staff must check these before completing. Zero for members. */
  openFollowUps: number;
  action: TaskAction;
};

/** Move an unfinished task between Pending, In progress and Blocked, or complete it. */
export function StatusControls({ task, hasOpenLink, openFollowUps, action: { act, pending } }: Props) {
  const [mode, setMode] = useState<"" | "blocked" | "completed">("");
  const [note, setNote] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const noteId = useId();
  const open = (next: typeof mode) => { setMode(mode === next ? "" : next); setNote(next === "blocked" ? task.blocked_reason ?? "" : ""); setReviewed(false); };
  const save = (status: string, text: string) =>
    act(() => changeStatus(task.id, { status, note: text, followups_reviewed: reviewed }), () => { setMode(""); setNote(""); });

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {task.status !== "in_progress" && (
          <button type="button" className="btn btn-quiet btn-small" disabled={pending} onClick={() => save("in_progress", "")}>
            {task.status === "blocked" ? "Resume work" : "Start work"}
          </button>
        )}
        {task.status !== "pending" && <button type="button" className="btn btn-quiet btn-small" disabled={pending} onClick={() => save("pending", "")}>Set to pending</button>}
        <button type="button" className="btn btn-quiet btn-small" aria-expanded={mode === "blocked"} onClick={() => open("blocked")}>
          {task.status === "blocked" ? "Change blocker" : "Mark blocked"}
        </button>
        <button type="button" className="btn btn-primary btn-small" aria-expanded={mode === "completed"} onClick={() => open("completed")}>Complete</button>
      </div>
      {mode !== "" && (
        <div className="mt-3 space-y-3 rounded-md bg-side p-4">
          <div>
            <label className="label" htmlFor={noteId}>
              {mode === "completed" ? "Completion note (optional)" : hasOpenLink ? "What is blocking it? (optional, it already waits on something)" : "What is blocking it?"}
            </label>
            <textarea id={noteId} className="field" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {mode === "completed" && openFollowUps > 0 && (
            <label className="flex min-h-9 items-start gap-3 text-[15px]">
              <input type="checkbox" className="check mt-0.5" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
              I&apos;ve checked the open follow-up. Completing the task won&apos;t close it.
            </label>
          )}
          <button type="button" className="btn btn-primary"
            disabled={pending || (mode === "blocked" && !hasOpenLink && !note.trim()) || (mode === "completed" && openFollowUps > 0 && !reviewed)}
            onClick={() => save(mode, note)}>
            {pending ? "Saving..." : mode === "completed" ? "Mark as completed" : "Save as blocked"}
          </button>
        </div>
      )}
    </div>
  );
}
