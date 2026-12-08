"use client";

import { useEffect, useState } from "react";

const KEY = "home-guide-seen";

/**
 * 1.6.6: « Le but de cette page » on the personal link (1.6.11: short paragraphs instead of bullets). Open on the first visit, folded afterwards
 * (remembered in localStorage; private browsing simply shows it open).
 */
export function HomeGuide({ title, lines }: { title: string; lines: string[] }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY)) setOpen(false);
      else window.localStorage.setItem(KEY, "1");
    } catch {
      // storage refused: keep it open
    }
  }, []);
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="card-edu px-4 py-3 text-sm"
      data-testid="home-guide"
    >
      <summary className="flex min-h-8 cursor-pointer items-center font-semibold text-primary">{title}</summary>
      <div className="mt-2 grid gap-2 leading-relaxed text-muted-foreground">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </details>
  );
}
