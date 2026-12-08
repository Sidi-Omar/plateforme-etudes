import Link from "next/link";
import { Plus } from "lucide-react";

/** 1.6.8: « + جديد » of the compact lists (same look as the learners dialog trigger); `label` is the accessible name. */
export function CompactNewLink({ href, label, short }: { href: string; label: string; short: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground no-underline hover:bg-primary/90"
    >
      <Plus className="size-4 shrink-0" aria-hidden />
      {short}
    </Link>
  );
}

/** 1.6.8: three key figures as one green strip (learners, circles, teachers). */
export function SummaryStrip({ items, testId }: { items: { testId: string; value: string; label: string }[]; testId: string }) {
  return (
    <section className="grid w-full grid-cols-3 divide-x divide-border rounded-xl bg-success/10 py-2 text-center rtl:divide-x-reverse" data-testid={testId}>
      {items.map((item) => (
        <p key={item.testId} className="min-w-0 px-1 leading-tight">
          <span className="block text-lg font-bold text-foreground" data-testid={item.testId} dir="ltr">
            {item.value}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{item.label}</span>
        </p>
      ))}
    </section>
  );
}
