"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function SubmitButton({
  label,
  pendingLabel,
  variant = "default",
  disabled = false,
}: {
  label: string;
  pendingLabel: string;
  variant?: "default" | "destructive" | "secondary" | "outline";
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} variant={variant}>
      {pending ? pendingLabel : label}
    </Button>
  );
}
