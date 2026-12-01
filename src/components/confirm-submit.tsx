"use client";

import { useState } from "react";
import { SubmitButton } from "./submit-button";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Trash2 } from "lucide-react";

export function ConfirmSubmit({
  action,
  fields,
  label,
  title,
  body,
  reasonLabel,
  pending,
  cancelLabel,
  variant = "outline",
  icon,
  confirmName,
}: {
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  label: string;
  title: string;
  body: string;
  reasonLabel?: string;
  pending: string;
  cancelLabel: string;
  variant?: "outline" | "destructive" | "default";
  /** Row action: the same compact trash icon as the table rows (view / edit / delete). */
  icon?: "trash";
  /** Strong confirmation: the user types this exact name (checked again on the server). */
  confirmName?: { label: string; expected: string };
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {icon ? (
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={() => setOpen(true)}
          className="inline-flex size-9 items-center justify-center rounded-md text-[#1F3A5F] hover:bg-[#E7EDF3]"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      ) : (
        <Button type="button" variant={variant} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-3">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {confirmName ? (
            <label className="grid gap-1 text-sm">
              <span>{confirmName.label}</span>
              <Input name="confirm_name" required autoComplete="off" placeholder={confirmName.expected} />
            </label>
          ) : null}
          {reasonLabel ? (
            <label className="grid gap-1 text-sm">
              <span>{reasonLabel}</span>
              <Input name="reason" required minLength={2} />
            </label>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {cancelLabel}
            </Button>
            <SubmitButton label={label} pendingLabel={pending} variant={variant === "default" ? "default" : variant} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
