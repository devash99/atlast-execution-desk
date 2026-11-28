"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** A side panel built on the browser's dialog, which keeps keyboard focus inside and closes with Escape. */
export function Drawer({ closeHref, label, children }: { closeHref: string; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const close = () => router.push(closeHref, { scroll: false });

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  return (
    <dialog ref={ref} aria-label={label} className="drawer"
      onCancel={(e) => { e.preventDefault(); close(); }}
      // a click on the dimmed area outside the panel lands on the dialog element itself
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="min-h-full px-5 pb-10 sm:px-7">
        <div className="sticky top-0 z-10 flex justify-end border-b border-line bg-surface py-3">
          <button type="button" className="btn btn-quiet btn-small" onClick={close}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
