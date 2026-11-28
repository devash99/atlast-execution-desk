"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; label: string };

export function AppHeader({ items, name, role, signOutAction }: {
  items: Item[]; name: string; role: string; signOutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = items.map((item) => {
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link key={item.href} href={item.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-md px-3 text-[15px] font-semibold ${active ? "bg-side text-ink" : "text-body hover:text-ink"}`}>
        {item.label}
      </Link>
    );
  });
  const account = (
    <>
      <span className="text-[15px]"><strong className="font-semibold">{name}</strong> <span className="text-muted">({role})</span></span>
      <form action={signOutAction}><button className="btn btn-quiet">Sign out</button></form>
    </>
  );

  return (
    <header className="border-b border-line bg-paper">
      <div className="flex min-h-[68px] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="whitespace-nowrap text-lg font-bold tracking-tight">Execution Desk</Link>
        <nav aria-label="Main" className="hidden gap-1 md:flex">{links}</nav>
        <div className="ml-auto hidden items-center gap-4 md:flex">{account}</div>
        <button type="button" className="btn btn-quiet ml-auto md:hidden" aria-expanded={open} aria-controls="phone-menu" onClick={() => setOpen(!open)}>
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open && (
        <div id="phone-menu" className="border-t border-line px-5 py-3 md:hidden">
          <nav aria-label="Main" className="flex flex-col">{links}</nav>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">{account}</div>
        </div>
      )}
    </header>
  );
}
