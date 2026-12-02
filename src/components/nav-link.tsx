"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function NavLink({
  href,
  children,
  compact = false,
}: {
  href: string;
  children: React.ReactNode;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center rounded-md border-s-[3px]",
        compact ? "min-h-11 justify-center gap-0 px-2" : "min-h-11 gap-2 px-3",
        active ? "border-brand-accent bg-sidebar-active text-primary-foreground" : "border-transparent text-sidebar-foreground hover:bg-card/10",
      )}
    >
      {children}
    </Link>
  );
}
