"use client";

import { useState } from "react";
import { runRemindersNow, setReminderStatus } from "@/app/(app)/tasks/actions";
import { Outcome, useTaskAction } from "@/components/tasks/use-task-action";

export function RunNow() {
  const { act, pending, result } = useTaskAction();
  return (
    <div>
      <button type="button" className="btn btn-quiet" disabled={pending} onClick={() => act(runRemindersNow)}>
        {pending ? "Running" : "Run now"}
      </button>
      <Outcome result={result} />
    </div>
  );
}

export function ReminderActions({ id, status, message }: { id: string; status: "open" | "handled"; message: string }) {
  const { act, pending, result } = useTaskAction();
  const [copied, setCopied] = useState<"" | "done" | "failed">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(message); setCopied("done"); }
    catch { setCopied("failed"); }
  };
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        {status === "open" && <button type="button" className="btn btn-quiet btn-small" onClick={copy}>Copy message</button>}
        <button type="button" className={`btn btn-small ${status === "open" ? "btn-primary" : "btn-quiet"}`} disabled={pending}
          onClick={() => act(() => setReminderStatus(id, status === "open" ? "handled" : "open"))}>
          {status === "open" ? "Mark as handled" : "Move back to handle"}
        </button>
        <span role="status" className="text-sm font-semibold">
          {copied === "done" ? "Copied. Nothing has been sent." : copied === "failed" ? "Couldn't copy. Select the message and copy it." : ""}
        </span>
      </div>
      <Outcome result={result} />
    </div>
  );
}
