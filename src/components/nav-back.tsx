"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CornerUpLeft } from "lucide-react";
import { parentHref } from "@/lib/parent-path";

// 1.2.5: the two buttons open the second header row; on a phone only their icons show (the label stays for screen readers).
const BUTTON =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-sm text-foreground transition-colors hover:bg-accent hover:text-accent-foreground sm:px-3";

export function NavBack({ backLabel, parentLabel }: { backLabel: string; parentLabel: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const parent = parentHref(pathname, tab);
  return (
    <div className="flex shrink-0 items-center gap-1.5" data-testid="nav-back">
      <button
        type="button"
        className={BUTTON}
        data-testid="nav-back-button"
        onClick={() => {
          if (window.history.length > 1) router.back();
          else router.push(parent);
        }}
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        <span className="max-sm:sr-only">{backLabel}</span>
      </button>
      <Link href={parent} className={BUTTON} data-testid="nav-parent-link">
        <CornerUpLeft className="size-4 rtl:-scale-x-100" aria-hidden />
        <span className="max-sm:sr-only">{parentLabel}</span>
      </Link>
    </div>
  );
}
