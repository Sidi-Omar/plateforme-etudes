"use client";

import { Select } from "@/components/ui/select";

/** Super-admin centre filter: submit as soon as a centre is picked (no « Afficher » button). */
export function CenterFilter({
  label,
  value,
  allLabel,
  centers,
}: {
  label: string;
  value: string;
  allLabel: string;
  centers: { id: string; name: string }[];
}) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2" data-testid="platform-filter">
      <label className="text-sm text-muted-foreground" htmlFor="dashboard-center">
        {label}
      </label>
      <Select
        id="dashboard-center"
        name="center"
        defaultValue={value}
        inline
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="">{allLabel}</option>
        {centers.map((center) => (
          <option key={center.id} value={center.id}>
            {center.name}
          </option>
        ))}
      </Select>
    </form>
  );
}
