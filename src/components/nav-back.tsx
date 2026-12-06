"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft, CornerUpLeft } from "lucide-react";
import { hasInAppPrevious, parentHref, recordAppPath, shouldUseHistoryBack } from "@/lib/parent-path";

// 1.5.8: 36 px on a phone, 44 px from sm up. 1.2.5: the two buttons open the second header row; on a phone only their icons show (the label stays for screen readers).
const BUTTON =
  "inline-flex min-h-9 min-w-9 shrink-0 sm:min-h-11 sm:min-w-11 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-sm text-foreground transition-colors hover:bg-accent hover:text-accent-foreground sm:px-3";

export function NavBack({ backLabel, parentLabel }: { backLabel: string; parentLabel: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const parent = parentHref(pathname, tab);
  useEffect(() => {
    recordAppPath(pathname, window.sessionStorage);
  }, [pathname]);
  return (
    <div className="flex shrink-0 items-center gap-1.5" data-testid="nav-back">
      <button
        type="button"
        className={BUTTON}
        data-testid="nav-back-button"
        onClick={() => {
          const stack = recordAppPath(pathname, window.sessionStorage);
          const referrer = document.referrer;
          if (
            shouldUseHistoryBack({
              referrer,
              origin: window.location.origin,
              inAppPrevious: hasInAppPrevious(stack),
            })
          ) {
            router.back();
          } else {
            router.push(parent);
          }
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
