"use client";

import { useActionState } from "react";
import { extractActions, type ExtractState } from "./extract-actions";

export function ExtractPanel({ meetingId, hasSuggestions, configured }: {
  meetingId: string; hasSuggestions: boolean; configured: boolean;
}) {
  const [state, action, pending] = useActionState<ExtractState>(extractActions.bind(null, meetingId), {});
  return (
    <form action={action}>
      <button type="submit" disabled={pending || !configured} className={`btn ${hasSuggestions ? "btn-quiet" : "btn-primary"}`}>
        {pending ? "Reading the notes" : hasSuggestions ? "Extract again" : "Extract actions"}
      </button>
      <p className="mt-3 max-w-[65ch] text-sm text-muted">
        {!configured
          ? "AI extraction isn't set up yet. Your notes are saved."
          : "This sends the meeting title, date, notes and participants (names, team role or type of outside contact) to Google Gemini. Use made-up sample data only."}
        {configured && hasSuggestions && " Extracting again replaces suggestions nobody has reviewed. Reviewed items are kept."}
      </p>
      {pending && <p role="status" className="mt-3 text-[15px]">This can take up to a minute.</p>}
      {!pending && state.error && <p role="alert" className="notice-error mt-4">{state.error}</p>}
      {!pending && state.done && <p role="status" className="notice-ok mt-4">{state.done}</p>}
    </form>
  );
}
