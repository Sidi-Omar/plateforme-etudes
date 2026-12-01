"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CornerUpLeft } from "lucide-react";
import { parentHref } from "@/lib/parent-path";

export function NavBack({ backLabel, parentLabel }: { backLabel: string; parentLabel: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const parent = parentHref(pathname, tab);
  return (
    <div className="ms-auto flex flex-wrap items-center gap-1">
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border bg-card px-3 text-sm text-foreground"
        onClick={() => {
          if (window.history.length > 1) router.back();
          else router.push(parent);
        }}
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {backLabel}
      </button>
      <Link href={parent} className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border bg-card px-3 text-sm text-foreground">
        <CornerUpLeft className="size-4 rtl:rotate-180" aria-hidden />
        {parentLabel}
      </Link>
    </div>
  );
}
