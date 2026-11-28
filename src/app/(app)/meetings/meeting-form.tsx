"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { CATEGORIES, characterCount, NOTES_LIMIT, normaliseLineBreaks, type MeetingFormValues } from "@/lib/meetings/schema";
import { saveMeeting, type MeetingFormState } from "./actions";

export type PersonOption = { id: string; name: string; affiliation: string | null; external: boolean };

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <p id={id} className="mt-1.5 text-[15px] font-semibold text-danger">{text}</p> : null;
}

export function MeetingForm({ meetingId, initial, people, cancelHref }: {
  meetingId: string | null; initial: MeetingFormValues; people: PersonOption[]; cancelHref: string;
}) {
  const [state, action, pending] = useActionState<MeetingFormState, FormData>(
    saveMeeting.bind(null, meetingId), { values: initial, attempt: 0 });
  const [notes, setNotes] = useState(initial.rawNotes);
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state.attempt > 0) alert.current?.focus(); }, [state.attempt]);

  const { values, errors } = state;
  const invalid = (name: keyof MeetingFormValues) =>
    errors?.[name] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {};
  const used = characterCount(normaliseLineBreaks(notes));

  const group = (title: string, external: boolean) => (
    <div>
      <p className="text-sm text-muted">{title}</p>
      <ul className="mt-1">
        {people.filter((p) => p.external === external).map((person) => (
          <li key={person.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
              <input type="checkbox" name="participantIds" value={person.id} defaultChecked={values.participantIds.includes(person.id)} className="size-5 accent-ink" />
              <span>{person.name}{person.affiliation && <span className="text-muted">, {person.affiliation}</span>}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    // The key re-applies the submitted values after a failed save, so nothing typed is lost.
    <form key={state.attempt} action={action} noValidate>
      {state.message && <p ref={alert} tabIndex={-1} role="alert" className="notice-error mb-6">{state.message}</p>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
        <div className="space-y-6">
          <div>
            <label htmlFor="title" className="label">Meeting title</label>
            <input id="title" name="title" defaultValue={values.title} className="field" {...invalid("title")} />
            <FieldError id="title-error" text={errors?.title} />
          </div>
          <div>
            <label htmlFor="rawNotes" className="label">Meeting notes</label>
            <p id="notes-help" className="mb-2 text-sm text-muted">Paste or type the notes as they are. Tasks will link back to sentences in this text.</p>
            <textarea id="rawNotes" name="rawNotes" rows={16} value={notes} onChange={(e) => setNotes(e.target.value)}
              className="field leading-relaxed" aria-invalid={errors?.rawNotes ? true : undefined}
              aria-describedby={errors?.rawNotes ? "rawNotes-error notes-help" : "notes-help"} />
            <p className={`mt-1.5 text-sm ${used > NOTES_LIMIT ? "font-semibold text-danger" : "text-muted"}`}>
              {used.toLocaleString("en-IN")} of {NOTES_LIMIT.toLocaleString("en-IN")} characters
            </p>
            <FieldError id="rawNotes-error" text={errors?.rawNotes} />
          </div>
          <div>
            <label htmlFor="discussionPoints" className="label">Key discussion points <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="discussionPoints" name="discussionPoints" rows={3} defaultValue={values.discussionPoints} className="field" {...invalid("discussionPoints")} />
            <FieldError id="discussionPoints-error" text={errors?.discussionPoints} />
          </div>
          <div>
            <label htmlFor="followUpRequirements" className="label">Follow-up requirements <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="followUpRequirements" name="followUpRequirements" rows={3} defaultValue={values.followUpRequirements} className="field" {...invalid("followUpRequirements")} />
            <FieldError id="followUpRequirements-error" text={errors?.followUpRequirements} />
          </div>
        </div>
        <div className="space-y-6 lg:border-l lg:border-line lg:pl-8">
          <div>
            <label htmlFor="meetingDate" className="label">Meeting date</label>
            <input id="meetingDate" name="meetingDate" type="date" defaultValue={values.meetingDate} className="field" {...invalid("meetingDate")} />
            <FieldError id="meetingDate-error" text={errors?.meetingDate} />
          </div>
          <div>
            <label htmlFor="category" className="label">Category</label>
            <select id="category" name="category" defaultValue={values.category} className="field" {...invalid("category")}>
              <option value="">Choose one</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <FieldError id="category-error" text={errors?.category} />
          </div>
          <fieldset aria-describedby={errors?.participantIds ? "participantIds-error" : undefined}>
            <legend className="label">Participants</legend>
            <div className="space-y-4">{group("Team", false)}{group("External", true)}</div>
            <FieldError id="participantIds-error" text={errors?.participantIds} />
          </fieldset>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-6">
        <button type="submit" disabled={pending} className="btn btn-primary">{pending ? "Saving" : "Save meeting"}</button>
        <Link href={cancelHref} className="btn btn-quiet">Cancel</Link>
      </div>
    </form>
  );
}
