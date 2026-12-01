"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";

export function ActionsMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onDoc(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <Button type="button" variant="secondary" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((value) => !value)}>
        <MoreHorizontal className="size-4" aria-hidden />
        {label}
      </Button>
      {/* Kept mounted while closed: a confirmation dialog opened from the menu lives in a portal,
          and unmounting the menu on the dialog's mousedown used to cancel the action. */}
      <div role="menu" hidden={!open} className={open ? "absolute end-0 z-30 mt-1 grid min-w-56 gap-1 rounded-lg bg-card p-2 shadow-md" : "hidden"}>
        {children}
      </div>
    </div>
  );
}
