import { describe, expect, it } from "vitest";
import {
  filterFollowUps, filterReminders, involvesOutside, isStale, parseFollowUpFilters, parseReminderFilters,
  runMessage, type Reminder,
} from "../src/lib/reminders/rules";
import type { FollowUp } from "../src/lib/tasks/rules";

const at = (text: string) => new Date(`${text}+05:30`);

describe("stale reminder list", () => {
  it("is stale when no run has ever succeeded", () => expect(isStale(null, at("2026-11-28T12:00:00"))).toBe(true));
  it("is current after today's 8 AM run", () => expect(isStale("2026-11-28T08:00:05+05:30", at("2026-11-28T23:00:00"))).toBe(false));
  it("waits 30 minutes after 8 AM before calling yesterday's run stale", () => {
    expect(isStale("2026-11-27T08:00:05+05:30", at("2026-11-28T08:29:00"))).toBe(false);
    expect(isStale("2026-11-27T08:00:05+05:30", at("2026-11-28T08:31:00"))).toBe(true);
  });
  it("before 8 AM compares with yesterday's scheduled time", () => {
    expect(isStale("2026-11-27T08:00:05+05:30", at("2026-11-28T02:00:00"))).toBe(false);
    expect(isStale("2026-11-27T07:00:00+05:30", at("2026-11-28T02:00:00"))).toBe(true);
  });
  it("reads database times written in UTC", () => expect(isStale("2026-11-28T02:30:04+00:00", at("2026-11-28T09:00:00"))).toBe(false));
});

const reminder = (change: Partial<Reminder>): Reminder => ({
  id: "r", task_id: "t1", follow_up_id: null, kind: "due_soon", target_due_date: "2026-11-30", recipient_id: null,
  draft_message: "m", status: "open", handled_by: null, handled_at: null, ...change,
});

describe("reminder filters", () => {
  const tasks = new Map([["t1", { owner_id: "team" }], ["t2", { owner_id: "outsider" }]]);
  const external = new Set(["outsider"]);
  const outside = (r: Reminder) => involvesOutside(r, tasks, external);
  const list = [
    reminder({ id: "soon" }),
    reminder({ id: "late", kind: "overdue", target_due_date: "2026-11-20", task_id: "t2" }),
    reminder({ id: "chase", task_id: null, follow_up_id: "f", target_due_date: "2026-11-29" }),
    reminder({ id: "done", status: "handled" }),
  ];
  const ids = (query: Record<string, string>) => filterReminders(list, parseReminderFilters(query), outside).map((r) => r.id);

  it("shows open ones, overdue first, then by date", () => expect(ids({})).toEqual(["late", "chase", "soon"]));
  it("filters by status and type", () => {
    expect(ids({ status: "handled" })).toEqual(["done"]);
    expect(ids({ kind: "overdue" })).toEqual(["late"]);
  });
  it("outside contacts means follow-ups and tasks an outsider owns", () => expect(ids({ outside: "1" })).toEqual(["late", "chase"]));
  it("ignores values it doesn't know", () => expect(parseReminderFilters({ status: "x", kind: "y", outside: "yes" })).toEqual({ status: "open", kind: "", outside: false }));
});

describe("follow-up filters", () => {
  const followUp = (id: string, change: Partial<FollowUp>): FollowUp => ({
    id, task_id: null, stakeholder_id: "a", assigned_to: null, description: id, due_date: null, status: "open", outcome_note: null, ...change,
  });
  const list = [followUp("undated", {}), followUp("later", { due_date: "2026-12-04" }), followUp("sooner", { due_date: "2026-11-20", stakeholder_id: "b" }), followUp("closed", { status: "done" })];
  const ids = (query: Record<string, string>) => filterFollowUps(list, parseFollowUpFilters(query)).map((f) => f.id);

  it("lists open ones by date with undated last", () => expect(ids({})).toEqual(["sooner", "later", "undated"]));
  it("filters closed and by contact", () => {
    expect(ids({ state: "closed" })).toEqual(["closed"]);
    expect(ids({ contact: "b" })).toEqual(["sooner"]);
  });
});

describe("run result wording", () => {
  it("counts restored reminders as added", () => expect(runMessage({ created: 2, restored: 1, retired: 1 })).toBe("Reminders updated: 3 added, 1 out of date removed."));
  it("says when nothing changed", () => expect(runMessage({ created: 0, restored: 0, retired: 0 })).toContain("already up to date"));
});
