import { describe, expect, it } from "vitest";
import { findQuote } from "../src/lib/review/quote";
import { approvalPayload, neededConfirmations, newDraft, type Person, type ReviewItem } from "../src/lib/review/rules";
import { ApprovalInput, ManualInput, SplitInput } from "../src/lib/review/schema";

const TEAM = "00000000-0000-4000-8000-000000000001";
const OUTSIDE = "00000000-0000-4000-8000-000000000002";
const people: Person[] = [
  { id: TEAM, name: "Team Person", external: false, affiliation: null },
  { id: OUTSIDE, name: "Outside Person", external: true, affiliation: "supplier" },
];
const item = (extra: Partial<ReviewItem> = {}): ReviewItem => ({
  id: "i", origin: "ai", item_type: "action", description: "Do it", source_evidence: "Do it.", evidence_start: 0,
  evidence_verified: true, owner_text: null, owner_person_id: null, deadline_text: null, due_date: null,
  priority: null, dependency_text: "something", follow_up_text: "AI note", flags: [], review_status: "pending_review",
  review_note: null, ...extra,
});

describe("starting values on the review screen", () => {
  it("guesses no date, dependency, chaser or founder request", () => {
    const d = newDraft(item({ flags: ["external_commitment", "founder_approval_suggested"] }), people);
    expect(d).toMatchObject({ due_date: "", depends_on: [], external_dependency: "", assigned_to: "", stakeholder_id: "", follow_up_date: "", attention_on: false });
  });
  it("fills the outside contact only when that contact is the owner", () => {
    expect(newDraft(item({ owner_person_id: OUTSIDE }), people)).toMatchObject({ follow_up_on: true, stakeholder_id: OUTSIDE });
  });
  it("does not carry an unverified quote forward", () => {
    expect(newDraft(item({ evidence_verified: false }), people).quote).toBe("");
  });
});

describe("confirmations", () => {
  const need = (extra: Partial<ReviewItem>, change = {}) => {
    const i = item(extra);
    return neededConfirmations({ ...newDraft(i, people), ...change }, i, people);
  };
  it("asks about a missing owner and date", () => expect(need({})).toEqual(["no_owner", "no_date"]));
  it("asks to check a worked-out date", () =>
    expect(need({ owner_person_id: TEAM, due_date: "2026-11-20", flags: ["date_derived"] })).toEqual(["derived_date"]));
  it("asks about the chaser, or about having no follow-up", () => {
    const extra = { owner_person_id: OUTSIDE, due_date: "2026-11-23" };
    expect(need(extra)).toEqual(["no_chaser"]);
    expect(need(extra, { follow_up_on: false })).toEqual(["no_follow_up"]);
  });
  it("asks nothing for a suggestion", () => expect(need({ item_type: "suggestion" })).toEqual([]));
  it("sends only ticks that still apply", () => {
    const i = item();
    const draft = { ...newDraft(i, people), owner_person_id: TEAM, confirmed: ["no_owner" as const, "no_date" as const] };
    expect(approvalPayload(draft, i, people).confirmed).toEqual(["no_date"]);
  });
  it("drops task details when the type is no longer an action", () => {
    const i = item();
    const p = approvalPayload({ ...newDraft(i, people), item_type: "suggestion", depends_on: [TEAM], follow_up_on: true, attention_on: true }, i, people);
    expect(p).toMatchObject({ depends_on: [], follow_up: null, founder_attention: null, external_dependency: null });
  });
});

describe("server-side input checks", () => {
  const i = item();
  const good = approvalPayload(newDraft(i, people), i, people);
  it("accept what the screen sends", () => expect(ApprovalInput.safeParse(good).success).toBe(true));
  it.each([
    ["a blank description", { description: "  " }], ["a made-up type", { item_type: "task" }],
    ["an impossible date", { due_date: "2026-02-30" }], ["a bad owner id", { owner_person_id: "me" }],
    ["an unknown confirmation", { confirmed: ["everything"] }],
  ])("reject %s", (_, change) => expect(ApprovalInput.safeParse({ ...good, ...change }).success).toBe(false));
  it("require two parts to split", () => expect(SplitInput.safeParse([{ description: "a", owner_person_id: null }]).success).toBe(false));
  it("turn browser line endings back into plain ones", () =>
    expect(ManualInput.parse({ quote: "a\r\nb", item_type: "action", description: "d" }).quote).toBe("a\nb"));
});

describe("highlighting the source", () => {
  it("converts the database character position when notes contain an emoji", () => {
    const notes = "🙂 Do it. Then. Do it.";
    const second = Array.from(notes).join("").lastIndexOf("Do it.");
    const savedStart = Array.from(notes.slice(0, second)).length;
    expect(findQuote(notes, "Do it.", savedStart)).toEqual({ start: second, end: second + 6 });
  });
  it("falls back to the first match, and finds nothing for a missing quote", () => {
    expect(findQuote("a Do it.", "Do it.", 40)).toEqual({ start: 2, end: 8 });
    expect(findQuote("abc", "xyz", 0)).toBeNull();
  });
});
