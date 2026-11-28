import { AppHeader } from "@/components/app-header";
import { Disclaimer } from "@/components/disclaimer";
import { isStaff, requireViewer, ROLE_LABEL } from "@/lib/viewer";
import { signOut } from "../auth-actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  // Only pages that exist are listed. Follow-ups is added when it is built.
  const items = isStaff(viewer.role)
    ? [{ href: "/overview", label: "Overview" }, { href: "/meetings", label: "Meetings" }, { href: "/review", label: "Review" }, { href: "/tracker", label: "Tracker" }]
    : [{ href: "/my-tasks", label: "My Tasks" }];

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader items={items} name={viewer.name} role={ROLE_LABEL[viewer.role]} signOutAction={signOut} />
      <main className="flex-1 px-5 py-8 sm:px-8">{children}</main>
      <footer className="border-t border-line px-5 py-4 sm:px-8"><Disclaimer /></footer>
    </div>
  );
}
