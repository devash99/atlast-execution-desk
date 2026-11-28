"use client";

import { useId, useState } from "react";
import { requestAttention } from "@/app/(app)/tasks/actions";
import type { TaskAction } from "./use-task-action";

/** Ask the founder for a decision, approval or action on an unfinished task. */
export function AttentionRequest({ taskId, action: { act, pending } }: { taskId: string; action: TaskAction }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("decision");
  const [reason, setReason] = useState("");
  const id = useId();
  return (
    <div>
      <button type="button" className="link min-h-11 cursor-pointer text-[15px]" aria-expanded={open} onClick={() => setOpen(!open)}>Ask the founder</button>
      {open && (
        <div className="mt-2 grid gap-3 rounded-md bg-side p-4 sm:grid-cols-[160px_1fr]">
          <div>
            <label className="label" htmlFor={`${id}-type`}>What kind</label>
            <select id={`${id}-type`} className="field" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="decision">Decision</option><option value="approval">Approval</option><option value="action">Action</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${id}-reason`}>What you need from the founder</label>
            <input id={`${id}-reason`} className="field" maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <button type="button" className="btn btn-primary justify-self-start sm:col-span-2" disabled={pending || !reason.trim()}
            onClick={() => act(() => requestAttention(taskId, { type, reason }), () => { setOpen(false); setReason(""); })}>
            Send to the founder
          </button>
        </div>
      )}
    </div>
  );
}
