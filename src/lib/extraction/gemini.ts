// Server only. The API key is read here and never sent to the browser.
import { SYSTEM_PROMPT } from "./prompt";
import { AiResponse, geminiSchema, type AiItem } from "./schema";

export const PROVIDER = "google-gemini";
export const modelName = () => process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
export const isConfigured = () => Boolean(process.env.GEMINI_API_KEY);

export type ExtractionResult =
  | { ok: true; items: AiItem[]; raw: string }
  | { ok: false; message: string; raw: string | null };

function endpoint(model: string) {
  // The test address is honoured only on this computer, so the key cannot be redirected elsewhere.
  const test = process.env.GEMINI_TEST_URL;
  const base = test && /^http:\/\/127\.0\.0\.1:\d+$/.test(test) ? test : "https://generativelanguage.googleapis.com";
  return `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
}

export async function extractWithGemini(prompt: string, model = modelName()): Promise<ExtractionResult> {
  const fail = (message: string, raw: string | null = null) => ({ ok: false as const, message, raw });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("AI extraction is not set up on this server.");

  const schema = geminiSchema();

  let response: Response;
  try {
    response = await fetch(endpoint(model), {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(50_000),
    });
  } catch (error) {
    const slow = error instanceof Error && error.name === "TimeoutError";
    return fail(slow ? "The AI service took too long to reply." : "The AI service could not be reached.");
  }

  const body = await response.text();
  if (!response.ok) {
    if (response.status === 429) return fail("The AI service's free limit has been reached. Try again later.", body.slice(0, 4000));
    if (response.status === 503) return fail("The AI service is busy right now. Try again in a few minutes.", body.slice(0, 4000));
    return fail(`The AI service returned an error (HTTP ${response.status}).`, body.slice(0, 4000));
  }

  let text = "";
  try {
    const candidate = JSON.parse(body).candidates?.[0];
    if (candidate?.finishReason !== "STOP") return fail("The AI reply was incomplete, so none of it was used.", body.slice(0, 100_000));
    text = (candidate.content?.parts ?? [])
      .filter((p: { thought?: boolean }) => !p.thought)
      .map((p: { text?: string }) => p.text ?? "").join("");
    const parsed = AiResponse.safeParse(JSON.parse(text));
    if (!parsed.success) return fail("The AI reply was not in the expected format, so none of it was used.", text);
    return { ok: true, items: parsed.data.items, raw: text };
  } catch {
    return fail("The AI reply could not be read, so none of it was used.", (text || body).slice(0, 100_000));
  }
}
