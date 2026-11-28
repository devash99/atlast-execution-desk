import { describe, expect, it } from "vitest";
import { describesFollowUp } from "../src/lib/review/rules";
import { csvCell, toCsv } from "../src/lib/tasks/csv";
import { describeLog, type LogRow } from "../src/lib/tasks/history";
import {
  addDays, filterQuery, filterTasks, isDueSoon, isOverdue, linkState, needsClarification,
  parseFilters, readyToUnblock, todayInIndia, type Dependency, type Task,
} from "../src/lib/tasks/rules";
import { CancelInput, StatusChange, TaskInput } from "../src/lib/tasks/schema";

const today = "2026-11-28";
const task = (id: string, extra: Partial<Task> = {}) => ({
  id, title: id, status: "pending", owner_id: "o", due_date: null, founder_attention: false,
  source_meeting_id: null, created_at: id, ...extra,
}) as Task;
const link = (task_id: string, depends_on_task_id: string | null, resolved_at: string | null = null): Dependency =>
  ({ id: "l", task_id, depends_on_task_id, external_description: depends_on_task_id ? null : "x", resolved_at, resolved_by: null });

describe("India dates", () => {
  it("changes day at midnight in India, not in UTC", () => {
    expect(todayInIndia(new Date("2026-11-27T18:29:00Z"))).toBe("2026-11-27");
    expect(todayInIndia(new Date("2026-11-27T18:30:00Z"))).toBe("2026-11-28");
  });
  it("adds days across a month end", () => expect(addDays("2026-11-28", 3)).toBe("2026-12-01"));
});

describe("dashboard rules", () => {
  it("overdue means unfinished and due before today", () => {
    expect(isOverdue(task("a", { due_date: "2026-11-27" }), today)).toBe(true);
    expect(isOverdue(task("a", { due_date: today }), today)).toBe(false);
    expect(isOverdue(task("a", { due_date: "2026-11-01", status: "completed" }), today)).toBe(false);
    expect(isOverdue(task("a", { due_date: "2026-11-01", status: "cancelled" }), today)).toBe(false);
    expect(isOverdue(task("a"), today)).toBe(false);
  });
  it("due soon is today through three days ahead", () => {
    const soon = (due_date: string) => isDueSoon(task("a", { due_date }), today);
    expect([soon("2026-11-27"), soon(today), soon("2026-12-01"), soon("2026-12-02")]).toEqual([false, true, true, false]);
  });
  it("needs clarification is an unfinished task missing an owner or date", () => {
    expect(needsClarification(task("a", { owner_id: null, due_date: today }))).toBe(true);
    expect(needsClarification(task("a"))).toBe(true);
    expect(needsClarification(task("a", { due_date: today }))).toBe(false);
    expect(needsClarification(task("a", { status: "completed" }))).toBe(false);
  });
  it("a link is satisfied when resolved or its task is completed, not when cancelled", () => {
    const tasks = new Map([["done", task("done", { status: "completed" })], ["gone", task("gone", { status: "cancelled" })], ["open", task("open")]]);
    expect(["done", "gone", "open"].map((id) => linkState(link("a", id), tasks))).toEqual(["done", "cancelled", "waiting"]);
    expect(linkState(link("a", "open", "t"), tasks)).toBe("resolved");
    const blocked = task("a", { status: "blocked" });
    expect(readyToUnblock(blocked, [link("a", "done"), link("a", null, "t")], tasks)).toBe(true);
    expect(readyToUnblock(blocked, [link("a", "done"), link("a", null)], tasks)).toBe(false);
    expect(readyToUnblock(blocked, [link("a", "gone")], tasks)).toBe(false);
    expect(readyToUnblock(blocked, [], tasks)).toBe(false);
    expect(readyToUnblock(task("a"), [link("a", "done")], tasks)).toBe(false);
  });
});

describe("tracker filters", () => {
  const all = [task("c"), task("a", { due_date: "2026-11-20" }), task("b", { due_date: "2026-11-29", owner_id: null }),
    task("z", { status: "completed" })];
  const ids = (params: Record<string, string>) => filterTasks(all, [], parseFilters(params), today).map((t) => t.id);
  it("shows open work by due date, undated last", () => expect(ids({})).toEqual(["a", "b", "c"]));
  it("combines filters", () => {
    expect(ids({ state: "closed" })).toEqual(["z"]);
    expect(ids({ show: "overdue" })).toEqual(["a"]);
    expect(ids({ owner: "none" })).toEqual(["b"]);
    expect(ids({ q: "B" })).toEqual(["b"]);
  });
  it("ignores unknown values and keeps defaults out of the address", () => {
    expect(parseFilters({ state: "x", show: "toString" })).toMatchObject({ state: "open", show: "" });
    expect(filterQuery(parseFilters({ show: "blocked" }), { task: "1" })).toBe("?show=blocked&task=1");
    expect(filterQuery(parseFilters({}))).toBe("");
  });
});

describe("CSV export", () => {
  it("stops cells being run as formulas", () => {
    for (const bad of ["=1+1", "+1", "-1", "@a"]) expect(csvCell(bad)).toBe(`'${bad}`);
    expect(csvCell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
  });
  it("quotes commas, quotes and line breaks", () => expect(toCsv([["a,b", 'c"d', "e\nf"]])).toBe('﻿"a,b","c""d","e\nf"\r\n'));
});

describe("history wording", () => {
  const names = { person: (id: unknown) => (id ? String(id) : "nobody"), task: (id: unknown) => String(id) };
  const log = (entity_type: string, action: string, old_values: object | null, new_values: object): LogRow =>
    ({ id: "1", actor_id: null, entity_type, entity_id: "e", action, old_values: old_values as never, new_values: new_values as never, created_at: "" });
  it("keeps a review question after approval", () => {
    expect(describeLog(log("extracted_items", "update", { review_status: "pending_review" }, { review_status: "needs_clarification", review_note: "Which Rahul?" }), names))
      .toEqual(["Queried during review: Which Rahul?"]);
  });
  it("words owner, date and status changes", () => {
    expect(describeLog(log("tasks", "update", { status: "pending", owner_id: null, due_date: "2026-11-28" }, { status: "blocked", blocked_reason: "Parts", owner_id: "Sana", due_date: null }), names))
      .toEqual(["Status: Pending to Blocked (Parts)", "Owner: nobody to Sana", "Due date: 28 Nov 2026 to none"]);
  });
});

describe("input checks", () => {
  it("accepts only the four status changes and rejects a made-up date", () => {
    expect(StatusChange.safeParse({ status: "cancelled", note: "", followups_reviewed: false }).success).toBe(false);
    expect(TaskInput.safeParse({ title: "t", description: "", owner_id: "", due_date: "2026-02-30", priority: "" }).success).toBe(false);
    expect(CancelInput.safeParse({ reason: "r", follow_ups: { "not-an-id": "keep" } }).success).toBe(false);
  });
});

describe("follow-up wording from the AI", () => {
  const people = [
    { id: "1", name: "Nisha Pillai", external: true, affiliation: "event partner" },
    { id: "2", name: "Farah Sheikh", external: true, affiliation: "mentor" },
  ];
  it("treats a bare name as no description", () => {
    for (const text of ["Nisha", "Dr. Sheikh", "Nisha Pillai", "", null]) expect(describesFollowUp(text, people)).toBe(false);
  });
  it("keeps a real description", () => expect(describesFollowUp("Confirm venue needs with Nisha", people)).toBe(true));
});
