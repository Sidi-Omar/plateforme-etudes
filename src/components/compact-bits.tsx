import Link from "next/link";
import { BarChart3, CircleCheck, Plus, Users } from "lucide-react";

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

/** 1.6.8: three key figures as coloured tiles (palette colours): total, active, third figure. */
const TILES = [
  { box: "bg-primary/10 text-primary", dot: "bg-primary text-primary-foreground", Icon: Users },
  { box: "bg-success/15 text-success", dot: "bg-success text-success-foreground", Icon: CircleCheck },
  { box: "bg-accent text-primary", dot: "bg-primary/80 text-primary-foreground", Icon: BarChart3 },
] as const;

export function SummaryStrip({ items, testId }: { items: { testId: string; value: string; label: string }[]; testId: string }) {
  return (
    <section className="grid w-full grid-cols-3 gap-1.5 text-center" data-testid={testId}>
      {items.map((item, index) => {
        const tile = TILES[index % TILES.length];
        return (
          <p key={item.testId} className={`min-w-0 rounded-xl px-1 py-1.5 leading-tight ${tile.box}`}>
            <span className={`mx-auto mb-0.5 flex size-6 items-center justify-center rounded-full ${tile.dot}`} aria-hidden>
              <tile.Icon className="size-3.5" />
            </span>
            <span className="block text-lg font-bold" data-testid={item.testId} dir="ltr">
              {item.value}
            </span>
            <span className="block truncate text-xs text-muted-foreground">{item.label}</span>
          </p>
        );
      })}
    </section>
  );
}
