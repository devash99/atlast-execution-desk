"use client";

import Link from "next/link";
import { useState } from "react";
import { respondAttention } from "@/app/(app)/tasks/actions";
import { Outcome, useTaskAction, type TaskAction } from "@/components/tasks/use-task-action";

export type Step = { id: string; label: string; detail: string; state: "done" | "cancelled" | "waiting" | "current" | "later" };

export type Request = {
  id: string; title: string; type: "decision" | "approval" | "action"; reason: string; facts: string; steps: Step[];
  source: { quote: string; before: string; after: string; meeting: string; meetingId: string } | null;
  meetingId: string | null;
};

const TYPE_NAME = { decision: "Decision", approval: "Approval", action: "Action" };
/** True when the reason only repeats the title, so printing it again would add nothing. */
const repeatsTitle = (r: Request) => plain(r.reason) === plain(r.title);
const plain = (text: string) => text.trim().replace(/[.!]+$/, "").toLowerCase();
const taskHref = (id: string) => `/tracker?state=all&task=${id}`;

function Chain({ steps }: { steps: Step[] }) {
  return (
    <ol aria-label="Order of work" className="mt-5 flex flex-col gap-2 rounded-md bg-side p-3 lg:flex-row lg:items-stretch">
      {steps.map((step, i) => (
        <li key={step.id} className="flex min-w-0 flex-1 flex-col gap-2 lg:flex-row lg:items-center">
          {i > 0 && <span aria-hidden className="self-center text-muted"><span className="lg:hidden">↓</span><span className="hidden lg:inline">→</span></span>}
          <div aria-current={step.state === "current" ? "step" : undefined}
            className={`w-full min-w-0 self-stretch rounded-md border px-3 py-2 ${step.state === "current" ? "border-ink bg-ink text-white" : step.state === "later" ? "border-dashed border-field bg-surface" : "border-line bg-surface"}`}>
            <p className="line-clamp-3 break-words text-[15px] font-semibold leading-snug">
              {step.state === "done" && <span aria-hidden className="mr-1 text-ok">✓</span>}{step.label}
            </p>
            <p className={`mt-0.5 text-[13px] ${step.state === "current" ? "text-white/85" : "text-muted"}`}>{step.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Card({ request, position, total, isFounder, action: { act, pending } }: {
  request: Request; position: number; total: number; isFounder: boolean; action: TaskAction;
}) {
  const [writing, setWriting] = useState(false);
  const [response, setResponse] = useState("");
  const [context, setContext] = useState(false);
  const { source } = request;
  return (
    <article aria-labelledby="request-title" className="rounded-[10px] border-2 border-ink bg-surface p-5 sm:p-6">
      <p className="border-b border-line pb-3 text-[15px] text-body">{TYPE_NAME[request.type]}, {position} of {total}</p>
      <h2 id="request-title" className="mt-4 break-words text-xl font-bold leading-snug sm:text-[22px]">{request.title}</h2>
      {!repeatsTitle(request) && <p className="mt-2 break-words text-[17px] text-body">{request.reason}</p>}
      <p className="mt-1 text-sm text-muted">{request.facts}</p>
      {request.steps.length > 0 && <Chain steps={request.steps} />}

      {source ? (
        <figure className="mt-5 border-l-[3px] border-mark-line pl-4">
          <figcaption className="text-sm text-muted">Meeting source: {source.meeting}</figcaption>
          <blockquote className="mt-1 whitespace-pre-line break-words leading-7">
            {context && source.before}<mark className="bg-mark px-1 text-ink">{source.quote}</mark>{context && source.after}
          </blockquote>
          <div className="flex flex-wrap gap-x-5">
            {(source.before.trim() || source.after.trim()) && (
              <button type="button" className="min-h-11 cursor-pointer text-sm font-semibold" aria-expanded={context} onClick={() => setContext(!context)}>
                {context ? "Hide source context" : "Show source context"}
              </button>
            )}
            <Link href={`/meetings/${source.meetingId}`} className="link flex min-h-11 items-center text-sm">Open full notes</Link>
          </div>
        </figure>
      ) : (
        <p className="mt-5 text-[15px] text-muted">
          {request.meetingId ? <>No verified source sentence. <Link href={`/meetings/${request.meetingId}`} className="link">Open full notes</Link></> : "Added by hand. There is no meeting source."}
        </p>
      )}

      {isFounder && writing && (
        <div className="mt-4">
          <label className="label" htmlFor="overview-response">Your response</label>
          <textarea id="overview-response" className="field" rows={3} maxLength={1000} autoFocus value={response} onChange={(e) => setResponse(e.target.value)} />
          <p className="mt-1 text-sm text-muted">Sending this closes the request. It doesn&apos;t complete or approve the task.</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {isFounder && (writing ? (
          <>
            <button type="button" className="btn btn-primary" disabled={pending || !response.trim()}
              onClick={() => act(() => respondAttention(request.id, response))}>{pending ? "Sending..." : "Send response"}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setWriting(false)}>Not now</button>
          </>
        ) : <button type="button" className="btn btn-primary" onClick={() => setWriting(true)}>Write your response</button>)}
        <Link href={taskHref(request.id)} className="link flex min-h-11 items-center text-[15px]">Open task</Link>
        {!isFounder && <span className="text-sm text-muted">Only the founder can answer.</span>}
      </div>
    </article>
  );
}

/** One request is shown in full; the rest wait below it and can be brought up. */
export function FounderQueue({ requests, isFounder }: { requests: Request[]; isFounder: boolean }) {
  const action = useTaskAction();
  const [chosen, setChosen] = useState("");
  const current = requests.find((r) => r.id === chosen) ?? requests[0];
  const others = requests.filter((r) => r !== current);

  return (
    <>
      {/* stays on screen after the answered card has gone */}
      <Outcome result={action.result} />
      {!current ? (
        <div className="mt-4 rounded-[10px] border border-line bg-surface p-6">
          <p className="font-bold">{isFounder ? "Nothing is waiting for you." : "Nothing is waiting for the founder."}</p>
          <p className="mt-1 text-body">A request appears here when someone chooses <strong>Ask the founder</strong> on a task.</p>
        </div>
      ) : (
        <div className="mt-4">
          <Card key={current.id} request={current} position={requests.indexOf(current) + 1} total={requests.length} isFounder={isFounder} action={action} />
        </div>
      )}
      {others.length > 0 && (
        <section aria-labelledby="also-heading" className="mt-6">
          <h2 id="also-heading" className="text-[15px] font-bold text-body">{isFounder ? "Also waiting on you" : "Also waiting on the founder"}</h2>
          <ul className="mt-2 space-y-2">
            {others.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="break-words font-semibold">
                    <span className="mr-2 inline-block rounded-md border border-line bg-side px-2 py-0.5 text-[13px] text-body">{TYPE_NAME[r.type]}</span>{r.title}
                  </p>
                  {!repeatsTitle(r) && <p className="mt-0.5 break-words text-[15px] text-body">{r.reason}</p>}
                </div>
                <button type="button" className="btn btn-quiet btn-small" aria-label={`Show request: ${r.title}`}
                  onClick={() => { setChosen(r.id); window.scrollTo({ top: 0 }); }}>Show</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
