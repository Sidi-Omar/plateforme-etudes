import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

const STEP_ON =
  "inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-md border border-border bg-card px-2 text-sm font-medium text-foreground no-underline sm:px-3";
const STEP_OFF =
  "inline-flex min-h-11 min-w-0 flex-1 cursor-not-allowed items-center justify-center gap-1 rounded-md border border-border bg-muted px-2 text-sm font-medium text-muted-foreground opacity-50 sm:px-3";

/** Previous / next learner button (session sheet and learner file). Disabled at either end of the list. */
export function StudentStep({
  href,
  label,
  ariaLabel,
  side,
  testId,
}: {
  href: string | null;
  label: string;
  ariaLabel: string;
  side: "prev" | "next";
  testId: string;
}) {
  const icon =
    side === "prev" ? (
      <ChevronLeft className="size-4 shrink-0 rtl:rotate-180" aria-hidden />
    ) : (
      <ChevronRight className="size-4 shrink-0 rtl:rotate-180" aria-hidden />
    );
  const content = (
    <>
      {side === "prev" ? icon : null}
      <span className="truncate">{label}</span>
      {side === "next" ? icon : null}
    </>
  );
  if (!href) {
    return (
      <button type="button" className={STEP_OFF} disabled aria-disabled="true" aria-label={ariaLabel} data-testid={testId}>
        {content}
      </button>
    );
  }
  return (
    <Link href={href} className={STEP_ON} aria-label={ariaLabel} data-testid={testId}>
      {content}
    </Link>
  );
}
