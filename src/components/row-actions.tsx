"use client";

import Link from "next/link";
import { Eye, Pencil, Trash2 } from "lucide-react";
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

const ICON = "inline-flex size-9 items-center justify-center rounded-md text-[#1F3A5F] hover:bg-[#E7EDF3]";

export function RowActions({ icons }: { icons: RowIcon[] }) {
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
