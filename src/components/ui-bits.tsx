import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import type { Translator } from "@/lib/i18n/translate";
import { BreadcrumbCurrent } from "./breadcrumb-current";

export function PageHeader({ title, hint, action, crumb, below }: { title: ReactNode; hint?: string; action?: ReactNode; crumb?: string; below?: ReactNode }) {
  const crumbTitle = crumb ?? (typeof title === "string" ? title : null);
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-3">
      {crumbTitle ? <BreadcrumbCurrent title={crumbTitle} /> : null}
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold leading-tight tracking-tight break-words sm:text-[1.75rem]">{title}</h1>
        {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
      {below ? <div className="w-full">{below}</div> : null}
    </div>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
    >
      <Plus className="size-4 shrink-0" aria-hidden />
      {children}
    </Link>
  );
}

export function ErrorNote({ code, t }: { code?: string; t: Translator }) {
  if (!code) return null;
  const key = `errors.${code}`;
  const message = t(key);
  return (
    <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {message === key ? t("errors.invalid") : message}
    </p>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}
