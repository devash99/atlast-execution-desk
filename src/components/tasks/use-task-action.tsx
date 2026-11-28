"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { TaskResult } from "@/app/(app)/tasks/actions";

/** Runs one server action at a time. `onSaved` runs only after a confirmed save. */
export function useTaskAction() {
  const [result, setResult] = useState<TaskResult | null>(null);
  const [pending, startTransition] = useTransition();
  const act = (work: () => Promise<TaskResult>, onSaved?: (result: TaskResult & { ok: true }) => void) => {
    setResult(null);
    startTransition(async () => {
      let outcome: TaskResult;
      try { outcome = await work(); }
      catch { outcome = { ok: false, message: "That may not have saved. Refresh the page to check before trying again." }; }
      setResult(outcome);
      if (outcome.ok) onSaved?.(outcome);
    });
  };
  return { act, pending, result };
}

export type TaskAction = ReturnType<typeof useTaskAction>;

/** The result of the last action, scrolled into view so it isn't missed. */
export function Outcome({ result }: { result: TaskResult | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) ref.current?.scrollIntoView({ block: "nearest" }); }, [result]);
  return (
    <div ref={ref} role="status" aria-live="polite" className="scroll-my-4">
      {result && <p className={`mt-3 ${result.ok ? "notice-ok" : "notice-error"}`}>{result.message}</p>}
    </div>
  );
}
