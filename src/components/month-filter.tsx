"use client";

import { Input } from "./ui/input";

/** Req-167.a: the dashboard month reloads as soon as a month is picked (no « Afficher » button). */
export function MonthFilter({ label, value, max }: { label: string; value: string; max: string }) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2" data-testid="month-filter">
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
        className="w-auto"
        onChange={(event) => {
          if (event.currentTarget.value) event.currentTarget.form?.requestSubmit();
        }}
      />
    </form>
  );
}
