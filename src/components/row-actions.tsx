"use client";

import Link from "next/link";
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ConfirmSubmit } from "./confirm-submit";

/** The one set of row actions (view / edit / delete) used by every list, as in the Apprenants list. */
export type RowIcon = {
  kind: "view" | "edit" | "delete";
  label: string;
  href?: string;
  /** Delete with the standard confirmation dialog. */
  confirm?: {
    action: (formData: FormData) => void | Promise<void>;
    fields: Record<string, string>;
    title: string;
    body: string;
    pending: string;
    cancelLabel: string;
    confirmName?: { label: string; expected: string };
  };
};

const ICON = "inline-flex size-9 items-center justify-center rounded-md text-primary hover:bg-accent";

const ICON_COMPACT = "inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent";

/** Phone card: view and edit stay visible, delete moves into a « ⋯ » menu (confirmation unchanged). */
function CompactRowActions({ icons }: { icons: RowIcon[] }) {
  const direct = icons.filter((icon) => !icon.confirm);
  const menu = icons.filter((icon) => icon.confirm);
  return (
    <span className="inline-flex items-center gap-1.5">
      {direct.map((icon) => {
        const Glyph = icon.kind === "edit" ? Pencil : Eye;
        return (
          <Link key={icon.kind} href={icon.href ?? "#"} aria-label={icon.label} title={icon.label} className={ICON_COMPACT}>
            <Glyph className="size-4" aria-hidden />
          </Link>
        );
      })}
      {menu.length ? (
        <details className="relative" data-testid="row-more">
          <summary aria-label={menu[0].label} title={menu[0].label} className={`${ICON_COMPACT} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            <MoreHorizontal className="size-4" aria-hidden />
          </summary>
          <div className="absolute end-0 top-8 z-20 rounded-md border border-border bg-card p-1 shadow-md">
            <RowActions icons={menu} />
          </div>
        </details>
      ) : null}
    </span>
  );
}

export function RowActions({ icons, compact = false }: { icons: RowIcon[]; compact?: boolean }) {
  if (compact) return <CompactRowActions icons={icons} />;
  return (
    <span className="inline-flex items-center gap-1">
      {icons.map((icon) => {
        if (icon.confirm) {
          return (
            <ConfirmSubmit
              key={icon.kind}
              action={icon.confirm.action}
              fields={icon.confirm.fields}
              label={icon.label}
              title={icon.confirm.title}
              body={icon.confirm.body}
              pending={icon.confirm.pending}
              cancelLabel={icon.confirm.cancelLabel}
              variant="destructive"
              icon="trash"
              confirmName={icon.confirm.confirmName}
            />
          );
        }
        const Glyph = icon.kind === "edit" ? Pencil : icon.kind === "delete" ? Trash2 : Eye;
        return (
          <Link key={icon.kind} href={icon.href ?? "#"} aria-label={icon.label} title={icon.label} className={ICON}>
            <Glyph className="size-4" aria-hidden />
          </Link>
        );
      })}
    </span>
  );
}
