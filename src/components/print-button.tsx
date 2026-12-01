"use client";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" className="no-print rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => window.print()}>
      {label}
    </button>
  );
}
