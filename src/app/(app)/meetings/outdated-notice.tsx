import { formatDateTime } from "@/lib/dates";

export function OutdatedNotice({ completedAt }: { completedAt: string }) {
  return (
    <p className="mt-4 rounded-md bg-mark px-4 py-3 text-[15px] text-ink">
      <strong>The last AI run is out of date.</strong> The notes were edited after it ran ({formatDateTime(completedAt)}).
      Check its suggestions against the current notes, or extract again.
    </p>
  );
}
