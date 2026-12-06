"use client";

import type { ChangeEvent } from "react";
import { Input } from "./ui/input";
import { Select } from "./ui/select";

/** 1.7.0: filters of the Séances page (month, circle, state); applied as soon as a value changes. */
export function SessionPlanFilters({
  month,
  maxMonth,
  monthLabel,
  circle,
  circleLabel,
  allCircles,
  circles,
  state,
  stateLabel,
  states,
  keep,
}: {
  month: string;
  maxMonth: string;
  monthLabel: string;
  circle: string;
  circleLabel: string;
  allCircles: string;
  circles: { id: string; name: string }[];
  state: string;
  stateLabel: string;
  states: { value: string; label: string }[];
  keep: Record<string, string>;
}) {
  function submit(event: ChangeEvent<HTMLSelectElement>) {
    event.currentTarget.form?.requestSubmit();
  }
  return (
    <form method="get" className="mb-3 flex flex-wrap items-end gap-2" data-testid="plan-filters">
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="grid gap-1 text-sm">
        <span className="text-muted-foreground">{monthLabel}</span>
        <Input
          name="month"
          type="month"
          dir="ltr"
          defaultValue={month}
          max={maxMonth}
          className="h-9 min-h-9 w-auto text-sm"
          onChange={(event) => {
            if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.currentTarget.value)) event.currentTarget.form?.requestSubmit();
          }}
        />
      </label>
      {circles.length > 1 ? (
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{circleLabel}</span>
          <Select name="circle" defaultValue={circle} onChange={submit} inline className="h-9 min-h-9 text-sm">
            <option value="">{allCircles}</option>
            {circles.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      {states.length ? (
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{stateLabel}</span>
          <Select name="state" defaultValue={state} onChange={submit} inline className="h-9 min-h-9 text-sm">
            {states.map((row) => (
              <option key={row.value} value={row.value}>
                {row.label}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
    </form>
  );
}
