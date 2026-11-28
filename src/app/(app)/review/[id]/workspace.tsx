"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { STATUS_LABEL, TYPE_LABEL } from "@/lib/extraction/labels";
import { findQuote } from "@/lib/review/quote";
import { newDraft, type Draft, type Person, type ReviewItem } from "@/lib/review/rules";
import { addItem, setItemStatus, type Result } from "../actions";
import { AddItemForm } from "./add-item-form";
import { ItemForm } from "./item-form";

export type WaitableTask = { id: string; title: string; owner: string | null; meeting: string | null };
export type ActiveDecision = { id: string; description: string; meeting: string; date: string };

const isOpen = (item: ReviewItem) => item.review_status === "pending_review" || item.review_status === "needs_clarification";
const reviewedLabel = (item: ReviewItem) =>
  item.review_status === "approved" && (item.item_type === "suggestion" || item.item_type === "open_question")
    ? "Acknowledged" : STATUS_LABEL[item.review_status];

/** Split and superseded items are replaced by others, so progress doesn't count them. */
const counts = (item: ReviewItem) => item.review_status !== "split" && item.review_status !== "superseded";
const kind = (item: ReviewItem) => [
  TYPE_LABEL[item.item_type],
  item.origin === "manual" && "added by hand",
  item.origin === "split" && "split from another item",
  item.review_status === "needs_clarification" && "needs clarification",
  !item.evidence_verified && "source not found",
].filter(Boolean).join(", ");

export function Workspace({ meetingId, notes, items, people, tasks, decisions }: {
  meetingId: string; notes: string; items: ReviewItem[]; people: Person[];
  tasks: WaitableTask[]; decisions: ActiveDecision[];
}) {
  const open = items.filter(isOpen);
  const reviewed = items.filter((i) => !isOpen(i));
  const [selectedId, setSelectedId] = useState<string | null>(open[0]?.id ?? null);
  // unsaved edits are kept per item, so opening another item doesn't lose them
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [pending, startTransition] = useTransition();
  const [selection, setSelection] = useState("");
  const [adding, setAdding] = useState<{ quote: string } | null>(null);
  const notesRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const range = selected?.evidence_verified ? findQuote(notes, selected.source_evidence, selected.evidence_start) : null;

  // bring the highlighted source into view inside the notes panel, without moving the page
  useEffect(() => {
    const box = notesRef.current, mark = markRef.current;
    if (box && mark) box.scrollTop += mark.getBoundingClientRect().top - box.getBoundingClientRect().top - 24;
  }, [selectedId, range?.start]);

  // the approve button can be far below the message, so make sure the outcome is seen
  useEffect(() => {
    if (result) statusRef.current?.scrollIntoView({ block: "nearest" });
  }, [result]);

  useEffect(() => {
    const read = () => {
      const box = notesRef.current, current = window.getSelection();
      if (!box || !current || current.rangeCount === 0) return;
      const picked = current.getRangeAt(0);
      if (!box.contains(picked.startContainer) || !box.contains(picked.endContainer)) return;
      const before = document.createRange();
      before.selectNodeContents(box);
      before.setEnd(picked.startContainer, picked.startOffset);
      const start = before.toString().length;
      setSelection(notes.slice(start, start + picked.toString().length).trim());
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [notes]);

  /** Shows an item in the card, bringing the card into view if it was chosen from further down. */
  const show = (id: string) => {
    setSelectedId(id);
    setResult(null);
    requestAnimationFrame(() => cardRef.current?.scrollIntoView({ block: "nearest" }));
  };

  /** Runs one server action. The next waiting item opens only after a confirmed save. */
  const act = (itemId: string | null, work: () => Promise<Result>, after: "next" | "stay" = "next") => {
    setResult(null);
    startTransition(async () => {
      let outcome: Result;
      try { outcome = await work(); }
      catch { outcome = { ok: false, message: "That may not have saved. Refresh the page to check before trying again." }; }
      setResult(outcome);
      if (!outcome.ok) return;
      // saving keeps the draft: follow-up and dependency fields are only stored at approval
      if (after === "next") {
        setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== itemId)));
        const index = open.findIndex((i) => i.id === itemId);
        const rest = [...open.slice(index + 1), ...open.slice(0, Math.max(index, 0))].filter((i) => i.id !== itemId);
        setSelectedId(rest[0]?.id ?? null);
      }
    });
  };

  return (
    <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section aria-labelledby="notes-heading" className="min-w-0 rounded-[10px] border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-4">
        <h2 id="notes-heading" className="text-lg font-bold">Meeting notes</h2>
        <div ref={notesRef} tabIndex={0} aria-label="Meeting notes text"
          className="mt-3 max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words text-[16px] leading-7 lg:max-h-[calc(100vh-13rem)]">
          {range ? <>{notes.slice(0, range.start)}<mark ref={markRef} className="rounded-sm bg-mark text-ink">{notes.slice(range.start, range.end)}</mark>{notes.slice(range.end)}</> : notes}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button type="button" className="btn btn-quiet" onClick={() => { setAdding({ quote: selection }); setResult(null); }}>
            {selection ? "Add item from selected text" : "Add an item"}
          </button>
          <p className="text-sm text-muted">Missed something? Select it in the notes.</p>
        </div>
        {adding && (
          <AddItemForm key={adding.quote} initialQuote={adding.quote} pending={pending} onCancel={() => setAdding(null)}
            onAdd={(input) => act(null, async () => {
              const outcome = await addItem(meetingId, input);
              if (outcome.ok) { setAdding(null); setSelection(""); if (outcome.id) setSelectedId(outcome.id); }
              return outcome;
            }, "stay")} />
        )}
      </section>

      <section aria-labelledby="items-heading" className="min-w-0">
        <h2 id="items-heading" className="text-lg font-bold">
          {open.length === 0 ? "Nothing waiting for review" : `${open.length} waiting for review`}
        </h2>
        <div className="mt-2 flex items-center gap-3">
          <progress className="progress" max={items.filter(counts).length || 1} value={reviewed.filter(counts).length} aria-label="Review progress" />
          <p className="shrink-0 text-sm text-muted">{reviewed.filter(counts).length} of {items.filter(counts).length} done</p>
        </div>
        <div ref={statusRef} role="status" aria-live="polite" className="scroll-my-4">
          {result && <p className={`mt-3 ${result.ok ? "notice-ok" : "notice-error"}`}>{result.message}</p>}
        </div>

        {selected && isOpen(selected) && (
          <article ref={cardRef} key={selected.id} aria-label="Item being reviewed" className="mt-4 scroll-my-4 rounded-[10px] border-2 border-ink bg-surface">
            <header className="px-5 pt-5 sm:px-6">
              <p className="text-sm text-muted">{kind(selected)}</p>
              <h3 className="mt-1 break-words text-xl font-bold leading-snug">{drafts[selected.id]?.description.trim() || selected.description}</h3>
            </header>
            {selected.evidence_verified && !range && (
              <p role="note" className="mx-5 mt-4 rounded-md bg-mark px-4 py-3 text-[15px] text-ink sm:mx-6">
                <strong>This sentence isn&apos;t in the current notes.</strong> It was in the earlier version the item came from. Check before you approve.
              </p>
            )}
            <ItemForm item={selected} people={people} tasks={tasks} decisions={decisions} pending={pending} selection={selection}
              draft={drafts[selected.id] ?? newDraft(selected, people)}
              onChange={(draft) => setDrafts((all) => ({ ...all, [selected.id]: draft }))}
              waitingActions={open.filter((i) => i.id !== selected.id && i.item_type === "action")} onOpen={show}
              meetingId={meetingId} act={(work, after) => act(selected.id, work, after)} />
          </article>
        )}
        {selected && !isOpen(selected) && (
          <article ref={cardRef} aria-label="Reviewed item" className="mt-4 rounded-[10px] border border-line bg-surface p-5">
            <p className="text-sm text-muted">{TYPE_LABEL[selected.item_type]}, {reviewedLabel(selected).toLowerCase()}</p>
            <h3 className="mt-1 break-words text-lg font-bold">{selected.description}</h3>
            <p className="mt-2 text-[15px] text-body">Its source is highlighted in the notes.</p>
          </article>
        )}

        {open.length > 0 && (
          <nav aria-labelledby="queue-heading" className="mt-8">
            <h3 id="queue-heading" className="text-[15px] font-bold">Waiting, in the order of the notes</h3>
            <ol className="mt-2 border-t border-line">
              {open.map((item) => {
                const current = item.id === selectedId;
                return (
                  <li key={item.id} className="border-b border-line">
                    <button type="button" aria-current={current ? "true" : undefined} onClick={() => show(item.id)}
                      className={`flex min-h-12 w-full cursor-pointer items-baseline justify-between gap-4 px-3 py-3 text-left ${current ? "bg-side" : "hover:bg-side"}`}>
                      <span className={`min-w-0 break-words text-[15px] ${current ? "font-bold" : "font-medium"}`}>{item.description}</span>
                      <span className="shrink-0 text-sm text-muted">{item.review_status === "needs_clarification" ? "To clarify" : TYPE_LABEL[item.item_type]}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {reviewed.length > 0 && (
          <details className="mt-8">
            <summary className="min-h-11 cursor-pointer py-2 text-[16px] font-bold">Reviewed ({reviewed.length})</summary>
            <ul className="border-t border-line">
              {reviewed.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3">
                  <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => show(item.id)}>
                    <span className="block text-sm text-muted">
                      {TYPE_LABEL[item.item_type]}, {reviewedLabel(item).toLowerCase()}
                      {item.review_status === "rejected" && item.review_note ? `: ${item.review_note}` : ""}
                    </span>
                    <span className="block text-[15px] font-semibold">{item.description}</span>
                  </button>
                  {item.review_status === "rejected" && (
                    <button type="button" className="btn btn-quiet" disabled={pending}
                      onClick={() => act(item.id, () => setItemStatus(meetingId, item.id, { status: "pending_review", note: "" }), "stay")}>
                      Return to review
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
