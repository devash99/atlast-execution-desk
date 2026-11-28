import { describe, expect, it } from "vitest";
import { dependencyChain, externalFollowUps, founderQueue, sourceContext, taskViews, unverified, type UnreviewedItem } from "../src/lib/overview/rules";
import type { Dependency, FollowUp, Task } from "../src/lib/tasks/rules";

const TODAY = "2026-11-28";
const task = (id: string, change: Partial<Task> = {}): Task => ({
  id, title: id, description: null, status: "pending", owner_id: "p", due_date: null, original_due_date: null, deadline_text: null,
  priority: null, blocked_reason: null, founder_attention: false, attention_type: null, attention_reason: null, attention_response: null,
  completion_note: null, completed_by: null, completed_at: null, cancel_reason: null, reopen_reason: null,
  source_meeting_id: null, extracted_item_id: null, created_by: "p", approved_by: null, created_at: "2026-11-01", updated_at: "2026-11-01", ...change,
});
const link = (task_id: string, depends_on_task_id: string | null, change: Partial<Dependency> = {}): Dependency =>
  ({ id: `${task_id}-${depends_on_task_id}`, task_id, depends_on_task_id, external_description: null, resolved_at: null, resolved_by: null, ...change });

describe("founder queue", () => {
  const tasks = [
    task("early", { founder_attention: true, due_date: "2026-11-20" }),
    task("holder", { founder_attention: true }),
    task("waiter"), task("quiet"),
  ];
  const links = [link("waiter", "holder")];

  it("puts the request holding up work first, then the earliest due date", () => {
    expect(founderQueue(tasks, links).map((t) => t.id)).toEqual(["holder", "early"]);
  });
  it("keeps an unanswered request even when its task is closed", () => {
    expect(founderQueue([task("done", { founder_attention: true, status: "completed" })], [])).toHaveLength(1);
  });
});

describe("order of work", () => {
  const tasks = [task("cad", { status: "completed" }), task("design"), task("order"), task("old", { status: "cancelled" })];
  const links = [link("design", "cad"), link("order", "design"), link("old", "design")];

  it("lists what came before, the task, and the unfinished work after it", () => {
    expect(dependencyChain(tasks[1], tasks, links).map((s) => [s.label, s.state])).toEqual([["cad", "done"], ["design", "current"], ["order", "later"]]);
  });
  it("is empty without links and ignores resolved ones", () => {
    expect(dependencyChain(tasks[1], tasks, [link("design", "cad", { resolved_at: "x" })])).toEqual([]);
  });
});

describe("views", () => {
  it("counts pending actions as every unfinished task, and lets blocked also be overdue", () => {
    const views = taskViews([
      task("a", { status: "blocked", due_date: "2026-11-27" }), task("b", { status: "in_progress", due_date: TODAY }),
      task("c", { due_date: "2026-12-01" }), task("d", { due_date: "2026-12-02" }), task("e", { status: "completed", due_date: "2026-11-01" }),
    ], TODAY);
    expect(views.overdue.map((t) => t.id)).toEqual(["a"]);
    expect(views.blocked.map((t) => t.id)).toEqual(["a"]);
    expect(views.dueSoon.map((t) => t.id)).toEqual(["b", "c"]);
    expect(views.pendingCount).toBe(4);
  });

  it("shows every open follow-up, undated last, marking the urgent ones", () => {
    const f = (id: string, due_date: string | null, status: FollowUp["status"] = "open"): FollowUp =>
      ({ id, task_id: "t", stakeholder_id: "s", assigned_to: null, description: id, due_date, status, outcome_note: null });
    expect(externalFollowUps([f("none", null), f("later", "2026-12-20"), f("soon", "2026-12-01"), f("closed", TODAY, "done")], TODAY)
      .map((x) => [x.id, x.urgent])).toEqual([["soon", true], ["later", false], ["none", false]]);
  });

  it("lists unreviewed actions and anything needing clarification, with age from the meeting", () => {
    const item = (id: string, item_type: UnreviewedItem["item_type"], review_status: UnreviewedItem["review_status"]): UnreviewedItem =>
      ({ id, meeting_id: "m", item_type, description: id, review_status, review_note: null });
    const result = unverified([item("act", "action", "pending_review"), item("idea", "suggestion", "pending_review"), item("ask", "open_question", "needs_clarification")],
      new Map([["m", "2026-11-17"]]), TODAY);
    expect(result.map((i) => [i.id, i.age])).toEqual([["act", 11], ["ask", 11]]);
  });

  it("finds the paragraph around a quote", () => {
    expect(sourceContext("A\n\nB one. Quote here. B two.\n\nC", "Quote here.")).toEqual({ before: "B one. ", quote: "Quote here.", after: " B two." });
    expect(sourceContext("A", "missing")).toBeNull();
  });
});
