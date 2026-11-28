export type Tone = "plain" | "alert" | "warn" | "good";

const TONE: Record<Tone, string> = {
  plain: "border-line bg-side text-body",
  alert: "border-transparent bg-danger-bg text-danger",
  warn: "border-transparent bg-mark text-ink",
  good: "border-transparent bg-ok-bg text-ok",
};

/** A short state label. The words carry the meaning; colour only helps. */
export function Chip({ tone = "plain", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-block rounded-md border px-2 py-0.5 text-[13px] font-semibold ${TONE[tone]}`}>{children}</span>;
}
