"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Tab = { key: string; href: string; label: string };

/**
 * 1.6.6: tabs of the personal link. A tap shows a spinner and « Chargement… » at once, and the tabs ignore other
 * taps until the new tab is there.
 */
export function HomeTabs({ tabs, current, label, loadingLabel }: { tabs: Tab[]; current: string; label: string; loadingLabel: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  return (
    <nav className="inline-flex w-fit rounded-full bg-muted p-1" aria-label={label} aria-busy={pending || undefined} data-testid="home-tabs">
      {tabs.map((tab) => {
        const loading = pending && target === tab.key;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            prefetch={false}
            aria-current={current === tab.key ? "page" : undefined}
            aria-disabled={pending || undefined}
            data-testid={`home-tab-${tab.key}`}
            data-loading={loading || undefined}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (pending || tab.key === current) return;
              setTarget(tab.key);
              startTransition(() => router.push(tab.href));
              // Never leave a parent stuck on « Chargement… »: past 8 s, load the page the classic way.
              window.setTimeout(() => {
                const wanted = new URL(tab.href, window.location.href);
                if (window.location.search !== wanted.search) window.location.assign(wanted.href);
              }, 8000);
            }}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium no-underline ${
              current === tab.key || loading ? "bg-card text-primary shadow-sm" : "text-muted-foreground"
            } ${pending ? "pointer-events-none" : ""} ${pending && !loading ? "opacity-60" : ""}`}
          >
            {loading ? (
              <>
                <span className="size-3.5 animate-spin rounded-full border-2 border-current border-e-transparent" aria-hidden />
                <span role="status">{loadingLabel}</span>
              </>
            ) : (
              tab.label
            )}
          </Link>
        );
      })}
    </nav>
  );
}
