"use client";

import { useState } from "react";
import { saveGroup } from "@/server/actions/groups";
import { useI18n } from "@/lib/i18n/provider";
import type { GroupSummary, Teacher } from "@/lib/types";
import { slotsByWeekday } from "@/lib/schedule";
import { Field } from "./ui-bits";
import { SubmitButton } from "./submit-button";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select } from "./ui/select";
import { displayName } from "@/lib/names";

type DayState = { weekday: number; checked: boolean; times: { start: string; end: string }[] };

export function GroupForm({
  group,
  teachers,
  establishments = [],
}: {
  group?: GroupSummary;
  teachers: Teacher[];
  establishments?: { id: string; name: string; nameAr: string | null }[];
}) {
  const { t, locale } = useI18n();
  const initial = group?.slots.length ? group.slots : [{ weekday: 6, start: "09:00", end: "10:30" }];
  const [days, setDays] = useState<DayState[]>(slotsByWeekday(initial));
  return (
    <form action={saveGroup} className="grid gap-4">
      {group ? <input type="hidden" name="id" value={group.id} /> : null}
      {!group && establishments.length === 1 ? <input type="hidden" name="establishment_id" value={establishments[0].id} /> : null}
      {!group && establishments.length > 1 ? (
        <Field label={t("establishment.title")}>
          <Select name="establishment_id" defaultValue={establishments[0].id}>
            {establishments.map((center) => (
              <option key={center.id} value={center.id}>
                {displayName(center, locale)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("common.nameAr")}>
          <Input name="name_ar" dir="rtl" defaultValue={group?.nameAr ?? ""} />
        </Field>
        <Field label={t("group.name")}>
          <Input name="name" dir="ltr" defaultValue={group?.name ?? ""} />
        </Field>
        <Field label={t("common.level")}>
          <Input name="level" defaultValue={group?.level ?? ""} />
        </Field>
        <Field label={t("group.teacher")}>
          <Select name="teacher_id" defaultValue={group?.teacherId ?? ""}>
            <option value="">{t("group.unassigned")}</option>
            {teachers.filter((teacher) => teacher.active).map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {displayName(teacher, locale)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("group.restriction")}>
          <Select name="gender_restriction" defaultValue={group?.genderRestriction ?? "mixed"}>
            <option value="mixed">{t("gender.mixed")}</option>
            <option value="male">{t("gender.male")}</option>
            <option value="female">{t("gender.female")}</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-2" data-testid="group-session-days">
        <p className="text-sm font-medium">{t("group.slots")}</p>
        {days.map((day) => (
          <div key={day.weekday} className="rounded-md border border-border px-3 py-2">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={day.checked}
                onChange={(event) => updateDay(day.weekday, { checked: event.target.checked })}
              />
              <span>{t(`weekday.${day.weekday}`)}</span>
            </label>
            {day.checked
              ? day.times.map((time, index) => (
                  <div key={index} className="mt-2 grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <input type="hidden" name="weekday" value={day.weekday} />
                    <Input
                      name="start_time"
                      type="time"
                      dir="ltr"
                      aria-label={t("group.slotTime")}
                      value={time.start}
                      onChange={(event) => updateTime(day.weekday, index, { start: event.target.value })}
                    />
                    <Input
                      name="end_time"
                      type="time"
                      dir="ltr"
                      aria-label={t("group.slotTime")}
                      value={time.end}
                      onChange={(event) => updateTime(day.weekday, index, { end: event.target.value })}
                    />
                    {day.times.length > 1 ? (
                      <Button type="button" variant="ghost" onClick={() => removeTime(day.weekday, index)}>
                        {t("group.removeSlot")}
                      </Button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))
              : null}
            {day.checked ? (
              <Button type="button" variant="outline" className="mt-2" onClick={() => addTime(day.weekday)}>
                {t("group.addDayTime")}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      <SubmitButton label={t("group.saveMeta")} pendingLabel={t("common.saving")} />
    </form>
  );

  function updateDay(weekday: number, patch: Partial<DayState>) {
    setDays(days.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)));
  }

  function updateTime(weekday: number, index: number, patch: Partial<DayState["times"][number]>) {
    setDays(
      days.map((day) =>
        day.weekday === weekday
          ? { ...day, times: day.times.map((time, timeIndex) => (timeIndex === index ? { ...time, ...patch } : time)) }
          : day,
      ),
    );
  }

  function addTime(weekday: number) {
    setDays(
      days.map((day) =>
        day.weekday === weekday ? { ...day, times: [...day.times, { start: "17:00", end: "18:30" }] } : day,
      ),
    );
  }

  function removeTime(weekday: number, index: number) {
    setDays(
      days.map((day) =>
        day.weekday === weekday ? { ...day, times: day.times.filter((_, timeIndex) => timeIndex !== index) } : day,
      ),
    );
  }
}
