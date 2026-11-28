import { afterEach, describe, expect, it, vi } from "vitest";
import { askGemini } from "../src/lib/extraction/gemini";
import { runOutdated } from "../src/lib/extraction/outdated";
import { addPoints, POINTS_PROMPT, PointsInput, PointsResponse, pointsSchema, pointsUserPrompt } from "../src/lib/extraction/points";

describe("drafted discussion points", () => {
  it("are added after typed text, which stays as it was", () => {
    expect(addPoints("My own line", ["Mounting layout", "my own line", " Mounting   layout "])).toBe("My own line\nMounting layout");
    expect(addPoints("", ["A", "B"])).toBe("A\nB");
    expect(addPoints("Keep  this  ", [])).toBe("Keep  this  ");
  });
  it("need notes within the limit", () => {
    expect(PointsInput.safeParse({ title: "t", notes: "  \n " }).success).toBe(false);
    expect(PointsInput.safeParse({ title: "t", notes: "x".repeat(30001) }).success).toBe(false);
    expect(PointsInput.safeParse({ title: "t", notes: "x" }).success).toBe(true);
  });
  it("are limited in number and length, with no limits sent in the reply shape", () => {
    expect(PointsResponse.safeParse({ points: Array(9).fill("a") }).success).toBe(false);
    expect(PointsResponse.safeParse({ points: ["a".repeat(201)] }).success).toBe(false);
    expect(JSON.stringify(pointsSchema())).not.toMatch(/"(maxLength|maxItems|minLength)"/);
  });

  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const reply = (text: string) => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-key");
    const f = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] })));
    vi.stubGlobal("fetch", f);
    return f;
  };
  const ask = () => askGemini({ system: POINTS_PROMPT, prompt: pointsUserPrompt("T", "notes"), schema: pointsSchema(), check: PointsResponse });

  it("uses a valid reply and sends only the title and notes", async () => {
    const f = reply('{"points":["Mounting"]}');
    expect(await ask()).toMatchObject({ ok: true, value: { points: ["Mounting"] } });
    const body = String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).not.toContain("unit-test-key");
    expect(body).not.toContain("Participants");
  });
  it("rejects a reply in the wrong shape", async () => {
    reply('{"points":"Mounting"}');
    expect((await ask()).ok).toBe(false);
  });
});

describe("outdated AI run", () => {
  it("is marked only when the saved notes differ from what the run read", () => {
    expect(runOutdated(null, "a")).toBe(false);
    expect(runOutdated({ notes_snapshot: "a" }, "a")).toBe(false);
    expect(runOutdated({ notes_snapshot: "a" }, "a ")).toBe(true);
  });
});
