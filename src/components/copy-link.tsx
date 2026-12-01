"use client";

import { useState } from "react";

export function CopyLink({ value, label, copied }: { value: string; label: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="min-h-11 rounded-md border border-border bg-card px-3 text-sm"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
      }}
    >
      {done ? copied : label}
    </button>
  );
}
