"use client";

import { useState, useTransition } from "react";
import { addPoints } from "@/lib/extraction/points";
import { draftDiscussionPoints, type PointsDraft } from "./points-actions";

export function DiscussionField({ value, onChange, notes, error, aiConfigured }: {
  value: string; onChange: (value: string) => void; notes: string; error?: string; aiConfigured: boolean;
}) {
  const [draft, setDraft] = useState<PointsDraft | null>(null);
  const [pending, start] = useTransition();

  const ask = () => {
    const title = document.querySelector<HTMLInputElement>("#title")?.value ?? "";
    setDraft(null);
    start(async () => {
      try { setDraft(await draftDiscussionPoints({ title, notes })); }
      catch { setDraft({ ok: false, message: "The draft didn't arrive. Nothing you typed has changed." }); }
    });
  };

  return (
    <div>
      <label htmlFor="discussionPoints" className="label">Key discussion points <span className="font-normal text-muted">(optional)</span></label>
      <textarea id="discussionPoints" name="discussionPoints" rows={5} value={value} onChange={(e) => onChange(e.target.value)}
        className="field" aria-invalid={error ? true : undefined} aria-describedby={error ? "discussionPoints-error" : undefined} />
      {error && <p id="discussionPoints-error" className="mt-1.5 text-[15px] font-semibold text-danger">{error}</p>}
      <button type="button" className="btn btn-quiet mt-2" disabled={pending || !aiConfigured || notes.trim() === ""} onClick={ask}>
        {pending ? "Drafting" : "Draft with AI"}
      </button>
      <p className="mt-2 text-sm text-muted">
        {aiConfigured
          ? "This sends the title and notes to Google Gemini. Use made-up sample data only. Nothing is saved until you save the meeting."
          : "AI isn't set up. Type the discussion points yourself."}
      </p>
      <div role="status">
        {draft && !draft.ok && <p className="notice-error mt-3">{draft.message}</p>}
        {draft?.ok && draft.points.length === 0 && <p className="mt-3 text-[15px]">The AI found no discussion points.</p>}
      </div>
      {draft?.ok && draft.points.length > 0 && (
        <section aria-label="AI draft of discussion points" className="mt-3 rounded-md bg-side p-4">
          <p className="text-[15px] font-bold">AI draft, not checked</p>
          <p className="mt-1 text-sm text-muted">Compare it with the notes. It can miss or misread things.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">{draft.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-small" onClick={() => { onChange(addPoints(value, draft.points)); setDraft(null); }}>
              Add to the box to edit
            </button>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setDraft(null)}>Discard</button>
          </div>
        </section>
      )}
    </div>
  );
}
