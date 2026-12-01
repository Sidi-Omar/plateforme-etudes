"use client";

/** A GET filter form that applies as soon as one of its fields changes (no « Afficher » button). */
export function AutoSubmitForm({ className, testId, children }: { className?: string; testId?: string; children: React.ReactNode }) {
  return (
    <form method="get" className={className} data-testid={testId} onChange={(event) => event.currentTarget.requestSubmit()}>
      {children}
    </form>
  );
}
