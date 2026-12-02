import * as React from "react";
import { cn } from "@/lib/utils";

type SelectProps = React.ComponentProps<"select"> & {
  /** 1.4.1: size to the content (toolbars, filters, pagers) instead of filling the line. */
  inline?: boolean;
};

/** Native <select> (keeps the platform picker, RTL/LTR and form behaviour) styled with the active palette tokens. */
export function Select({ className, inline = false, ...props }: SelectProps) {
  return (
    <select
      className={cn(
        "flex min-h-11 rounded-md border border-input bg-card px-3 text-base text-foreground disabled:opacity-60",
        inline ? "w-auto" : "w-full",
        className,
      )}
      {...props}
    />
  );
}
