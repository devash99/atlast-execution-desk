import type { Metadata } from "next";
import Link from "next/link";
import { NoPermission } from "@/components/no-permission";
import { loadReminders, loadRuns } from "@/lib/reminders/queries";
import { parseFollowUpFilters, parseReminderFilters } from "@/lib/reminders/rules";
import { loadTracker } from "@/lib/tasks/queries";
import { todayInIndia } from "@/lib/tasks/rules";
import { isStaff, requireViewer } from "@/lib/viewer";
import { FollowUpList } from "./follow-up-list";
import { ReminderList } from "./reminder-list";

export const metadata: Metadata = { title: "Follow-ups | Execution Desk" };

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  if (!isStaff(viewer.role)) return <NoPermission />;
  const params = await searchParams;
  const tab = params.tab === "reminders" ? "reminders" : "follow-ups";
  const [data, reminders, runs] = await Promise.all([loadTracker(), loadReminders(), loadRuns()]);
  const counts = {
    "follow-ups": data.followUps.filter((f) => f.status === "open").length,
    reminders: reminders.filter((r) => r.status === "open").length,
  };
  const tabs = [
    { id: "follow-ups", href: "/follow-ups", label: "Follow-ups" },
    { id: "reminders", href: "/follow-ups?tab=reminders", label: "Reminders" },
  ] as const;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold tracking-tight">Follow-ups</h1>
      <nav aria-label="Follow-up views" className="mt-4 flex gap-6 border-b border-line">
        {tabs.map((t) => (
          <Link key={t.id} href={t.href} aria-current={tab === t.id ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-[3px] font-semibold ${tab === t.id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {t.label} ({counts[t.id]})
          </Link>
        ))}
      </nav>
      {tab === "reminders"
        ? <ReminderList data={data} reminders={reminders} runs={runs} filters={parseReminderFilters(params)} />
        : <FollowUpList data={data} filters={parseFollowUpFilters(params)} today={todayInIndia()} />}
    </div>
  );
}
