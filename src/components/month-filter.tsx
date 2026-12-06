"use client";

import { Input } from "./ui/input";

/** Req-167.a: the dashboard month reloads as soon as a month is picked (no « Afficher » button). */
export function MonthFilter({ label, value, max }: { label: string; value: string; max: string }) {
  return (
    <form method="get" className="flex items-center gap-2" data-testid="month-filter">
      <label className="text-sm text-muted-foreground" htmlFor="dashboard-month">
        {label}
      </label>
      <Input
        id="dashboard-month"
        name="month"
        type="month"
        dir="ltr"
        defaultValue={value}
        max={max}
        className="h-9 min-h-9 min-w-0 flex-1 sm:h-11 sm:min-h-11 sm:w-auto sm:flex-none"
        onChange={(event) => {
          // Browsers without a month picker show a text field: submit only once a full YYYY-MM is typed.
          if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.currentTarget.value)) event.currentTarget.form?.requestSubmit();
        }}
      />
    </form>
  );
}
