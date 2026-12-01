import * as React from "react";
import { cn } from "@/lib/utils";

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "flex min-h-11 w-full rounded-md border border-input bg-card px-3 text-base",
        className,
      )}
      {...props}
    />
  );
}
