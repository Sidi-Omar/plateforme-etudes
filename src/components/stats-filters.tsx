"use client";

import type { ChangeEvent } from "react";
import { Select } from "@/components/ui/select";

/** Period / teacher filters for /groups stats: submit as soon as a value changes (no « Afficher » button). */
export function StatsFilters({
  period,
  periodLabel,
  monthOption,
  weekOption,
  teacherId,
  teacherLabel,
  allTeachers,
  teachers,
}: {
  period: "month" | "week7";
  periodLabel: string;
  monthOption: string;
  weekOption: string;
  teacherId?: string;
  teacherLabel?: string;
  allTeachers?: string;
  teachers?: { id: string; name: string }[];
}) {
  function submit(event: ChangeEvent<HTMLSelectElement>) {
    event.currentTarget.form?.requestSubmit();
  }
  return (
    <form method="get" className="flex flex-wrap items-end gap-2" data-testid="stats-period">
      <label className="grid gap-1 text-sm">
        <span className="text-muted-foreground">{periodLabel}</span>
        <Select
          name="period"
          defaultValue={period}
          onChange={submit}
          inline className="text-sm"
        >
          <option value="month">{monthOption}</option>
          <option value="week7">{weekOption}</option>
        </Select>
      </label>
      {teachers ? (
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{teacherLabel}</span>
          <Select
            name="teacher"
            defaultValue={teacherId ?? ""}
            onChange={submit}
            inline className="text-sm"
          >
            <option value="">{allTeachers}</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
    </form>
  );
}
