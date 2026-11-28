import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deriveDueDate } from "../src/lib/extraction/dates";
import { addDays } from "../src/lib/tasks/rules";

const script = readFileSync("supabase/reset_demo.sql", "utf8");
const templates = [...script.matchAll(/\$n\$([\s\S]*?)\$n\$/g)].map((m) => m[1]);
const samples = ["1-prototype-review", "2-supplier-check-in", "3-mentor-incubator-review"]
  .map((name) => readFileSync(`samples/notes/${name}.txt`, "utf8").replace(/\n$/, ""));

const written = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const fill = (template: string, shift: number) => template
  .replace(/\{D:([\d-]+)\}/g, (_, d) => written(addDays(d, shift), { day: "numeric", month: "long" }))
  .replace(/\{W:([\d-]+)\}/g, (_, d) => written(addDays(d, shift), { weekday: "long" }));

describe("demo reset notes", () => {
  it("with no date shift, are exactly the frozen sample notes", () => {
    expect(templates).toHaveLength(3);
    expect(templates.map((t) => fill(t, 0))).toEqual(samples);
  });

  // the meeting that carries each dated phrase, and the wording before the date
  const dated = templates.flatMap((template, index) =>
    [...template.matchAll(/\b(by|on|after) \{([DW]):([\d-]+)\}/g)]
      .map((m) => ({ meeting: ["2026-11-17", "2026-11-20", "2026-11-25"][index], lead: m[1], type: m[2], date: m[3] })));

  it("keeps the app reading every moved deadline as the intended date, for a year of reset days", () => {
    expect(dated.length).toBeGreaterThanOrEqual(7);
    const wrong: string[] = [];
    for (let shift = 0; shift < 800; shift += 1) {
      for (const phrase of dated.filter((p) => p.lead !== "after")) {
        const due = addDays(phrase.date, shift);
        const wording = `${phrase.lead} ${written(due, phrase.type === "D" ? { day: "numeric", month: "long" } : { weekday: "long" })}`;
        const read = deriveDueDate(wording, addDays(phrase.meeting, shift)).dueDate;
        if (read !== due) wrong.push(`${wording}, meeting ${addDays(phrase.meeting, shift)}: read ${read}, meant ${due}`);
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
  });
});
