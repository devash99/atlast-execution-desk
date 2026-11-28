import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkItem, type Person } from "../src/lib/extraction/check";
import { deriveDueDate } from "../src/lib/extraction/dates";
import { extractWithGemini } from "../src/lib/extraction/gemini";
import { describeParticipant, SYSTEM_PROMPT, userPrompt } from "../src/lib/extraction/prompt";
import { AiResponse, geminiSchema, type AiItem } from "../src/lib/extraction/schema";

const people: Person[] = (JSON.parse(readFileSync("samples/people.json", "utf8")) as { full_name: string }[])
  .map((p, i) => ({ id: `p${i}`, full_name: p.full_name }));
const notes = "Rahul Nair will finish the CAD by Friday.\nBoth are high priority.\n\nRahul to look at it next week.";
const item = (extra: Partial<AiItem>): AiItem => ({
  item_type: "action", description: "d", quote: "Rahul Nair will finish the CAD by Friday.",
  owner_text: "Rahul Nair", deadline_text: "by Friday", priority: null,
  dependency_text: null, follow_up_text: null, flags: [], ...extra,
});
const check = (extra: Partial<AiItem>) => checkItem(item(extra), notes, "2026-11-17", people);

describe("date rules", () => {
  it.each([
    ["by Friday", "2026-11-20", true], ["by Tuesday", "2026-11-24", true],
    ["by 24 November", "2026-11-24", false], ["November 30th", "2026-11-30", false],
    ["by 5 January", "2027-01-05", false],
    ["next week", null, false], ["by next week Friday", null, false],
    ["this month", null, false], ["once the design is approved", null, false],
    ["31 November", null, false], ["November 3 or 4", null, false], ["Monday or Tuesday", null, false],
  ])("%s", (wording, dueDate, needsConfirmation) => {
    expect(deriveDueDate(wording, "2026-11-17")).toEqual({ dueDate, needsConfirmation });
  });
  it("leaves two full dates undated", () => {
    expect(deriveDueDate("23 November or 24 November", "2026-11-17").dueDate).toBeNull();
  });
  it("leaves a range of days undated", () => {
    expect(deriveDueDate("23 or 24 November", "2026-11-17").dueDate).toBeNull();
  });
});

describe("reply shape sent to Gemini", () => {
  const sent = JSON.stringify(geminiSchema());
  it("has no length or list limits", () => {
    expect(sent).not.toMatch(/"(\$schema|minLength|maxLength|minItems|maxItems|pattern|format)"/);
  });
  it("keeps every field, the allowed values and the required list", () => {
    const s = geminiSchema() as { properties: { items: { items: { properties: object; required: string[] } } } };
    const fields = Object.keys(AiResponse.shape.items.element.shape);
    expect(Object.keys(s.properties.items.items.properties)).toEqual(fields);
    expect(s.properties.items.items.required).toEqual(fields);
    expect(sent).toContain('"open_question"');
    expect(sent).toContain('"changes_earlier_decision"');
  });
  it("still rejects replies that break the limits", () => {
    expect(AiResponse.safeParse({ items: Array(61).fill(item({})) }).success).toBe(false);
    expect(AiResponse.safeParse({ items: [item({ description: "x".repeat(501) })] }).success).toBe(false);
    expect(AiResponse.safeParse({ items: [item({ quote: "" })] }).success).toBe(false);
  });
});

describe("AI instructions", () => {
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const runs = (s: string, n: number) => words(s).map((_, i, w) => w.slice(i, i + n).join(" ")).filter((r) => r.split(" ").length === n);
  it("copy no four-word run, name or organisation from the evaluation notes", () => {
    const samples = ["1-prototype-review", "2-supplier-check-in", "3-mentor-incubator-review"]
      .map((f) => readFileSync(`samples/notes/${f}.txt`, "utf8")).join("\n");
    const inPrompt = new Set(runs(SYSTEM_PROMPT, 4));
    expect(runs(samples, 4).filter((r) => inPrompt.has(r))).toEqual([]);
    const names = [...people.flatMap((p) => p.full_name.split(" ")), "Vellora", "Lantern"];
    expect(names.filter((n) => new RegExp(`\\b${n}\\b`).test(SYSTEM_PROMPT))).toEqual([]);
  });
  it("describe each participant with only name, role and outside type", () => {
    const base = { full_name: "A B", affiliation: null, app_role: null, kind: "internal" };
    expect(describeParticipant({ ...base, app_role: "admin" })).toBe("A B (our team: founder)");
    expect(describeParticipant({ ...base, app_role: "coordinator" })).toBe("A B (our team: coordinator)");
    expect(describeParticipant({ ...base, app_role: "member" })).toBe("A B (our team)");
    expect(describeParticipant({ ...base, kind: "external", affiliation: "supplier" })).toBe("A B (outside the team: supplier)");
    const extra = { ...base, id: "secret-id", email: "a@example.com" };
    const sent = userPrompt({ title: "T", meetingDate: "2026-01-01", participants: [extra], notes: "N" });
    expect(sent).not.toMatch(/secret-id|a@example\.com/);
  });
});

describe("source checks", () => {
  it("flags a quote that is not in the notes", () => {
    expect(check({ quote: "Rahul Nair will finish it today." }).flags).toContain("quote_not_found");
  });
  it("removes an invented owner", () => {
    const r = check({ owner_text: "Priya Das" });
    expect([r.owner_text, r.owner_person_id]).toEqual([null, null]);
    expect(r.flags).toEqual(expect.arrayContaining(["owner_not_in_notes", "missing_owner"]));
  });
  describe("a full name where the notes give only the first name", () => {
    const text = "Sana will draw it.\n\nPriya was away.\n\nRahul to look at it next week.\n\nSomeone should file it.";
    const run = (owner_text: string, quote: string) =>
      checkItem(item({ owner_text, quote, deadline_text: null }), text, "2026-11-17", people);
    const idOf = (name: string) => people.find((p) => p.full_name === name)!.id;
    it("keeps the wording from the quote and matches the person", () => {
      const r = run("Sana Qureshi", "Sana will draw it.");
      expect([r.owner_text, r.owner_person_id]).toEqual(["Sana", idOf("Sana Qureshi")]);
      expect(r.flags).not.toContain("missing_owner");
    });
    it("does not accept a choice between two people sharing that first name", () => {
      const r = run("Rahul Verma", "Rahul to look at it next week.");
      expect([r.owner_text, r.owner_person_id]).toEqual(["Rahul", null]);
      expect(r.flags).toContain("ambiguous_owner");
    });
    it("removes the owner when the first name is elsewhere in the notes, not in the quote", () => {
      const r = run("Priya Das", "Someone should file it.");
      expect(r.owner_text).toBeNull();
      expect(r.flags).toContain("owner_not_in_notes");
    });
    it("removes the owner when the quote is not in the notes", () => {
      expect(run("Sana Qureshi", "Sana will file it.").owner_text).toBeNull();
    });
  });
  it("does not choose between two people with the same first name", () => {
    const r = check({ owner_text: "Rahul" });
    expect(r.owner_person_id).toBeNull();
    expect(r.flags).toContain("ambiguous_owner");
  });
  it("removes an invented deadline and its date", () => {
    const r = check({ deadline_text: "by 1 December" });
    expect([r.deadline_text, r.due_date]).toEqual([null, null]);
    expect(r.flags).toContain("deadline_not_in_notes");
  });
  it("keeps a priority only when the same paragraph states it", () => {
    expect(check({ priority: "High" }).priority).toBe("High");
    expect(check({ priority: "High", quote: "Rahul to look at it next week.", deadline_text: "next week" }).priority).toBeNull();
    expect(check({ priority: "Low" }).priority).toBeNull();
  });
  it("gives suggestions no owner, date or priority", () => {
    const r = check({ item_type: "suggestion", priority: "High" });
    expect([r.owner_text, r.due_date, r.priority]).toEqual([null, null, null]);
  });
});

// This tests the app's fixed rules, NOT the AI. It feeds the expected wording through
// the checks and confirms they agree with the frozen baseline.
describe("fixed rules agree with the frozen sample baseline", () => {
  const files = ["1-prototype-review", "2-supplier-check-in", "3-mentor-incubator-review"];
  it.each(files)("%s", (name) => {
    const sample = JSON.parse(readFileSync(`samples/expected/${name}.json`, "utf8"));
    const text = readFileSync(`samples/notes/${name}.txt`, "utf8");
    for (const e of sample.items) {
      const r = checkItem({
        item_type: e.item_type, description: e.description, quote: e.evidence, owner_text: e.owner_text,
        deadline_text: e.deadline_text, priority: e.priority, dependency_text: null, follow_up_text: null, flags: [],
      }, text, sample.date, people);
      const ownerName = people.find((p) => p.id === r.owner_person_id)?.full_name ?? null;
      expect({ id: e.id, owner: ownerName, due: r.due_date, priority: r.priority, quoted: !r.flags.includes("quote_not_found") })
        .toEqual({ id: e.id, owner: e.owner, due: e.due_date, priority: e.priority, quoted: true });
    }
  });
});

describe("AI service failures", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const reply = (status: number, body: unknown) => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-key");
    const fetcher = vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  };
  const ok = (text: string, finishReason = "STOP") => ({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });

  it("accepts a valid reply and keeps the key out of the address and body", async () => {
    const f = reply(200, ok(JSON.stringify({ items: [item({})] })));
    expect((await extractWithGemini("x")).ok).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url + String(init.body)).not.toContain("unit-test-key");
  });
  it.each([
    ["free limit", 429, {}], ["server error", 500, "oops"], ["not JSON", 200, ok("hello")],
    ["wrong shape", 200, ok('{"items":[{"item_type":"task"}]}')], ["cut off", 200, ok('{"items":[]}', "MAX_TOKENS")],
  ])("%s gives a failure, not items", async (_n, status, body) => {
    reply(status as number, body);
    expect((await extractWithGemini("x")).ok).toBe(false);
  });
  it("handles a missing key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await extractWithGemini("x")).ok).toBe(false);
  });
});
