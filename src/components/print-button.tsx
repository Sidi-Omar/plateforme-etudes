"use client";

import { Printer } from "lucide-react";

/** 1.6.7: `iconOnly` = 32 px icon button (compact learners toolbar); the label stays as aria-label and tooltip. */
export function PrintButton({ label, iconOnly = false }: { label: string; iconOnly?: boolean }) {
  if (iconOnly) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        className="no-print inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary hover:bg-accent"
        onClick={() => window.print()}
      >
        <Printer className="size-4" aria-hidden />
      </button>
    );
  }
  return (
    <button type="button" className="no-print rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => window.print()}>
      {label}
    </button>
  );
}
