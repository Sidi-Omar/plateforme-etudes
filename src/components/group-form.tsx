"use client";

import { useState } from "react";
import { saveGroup } from "@/server/actions";
import { useI18n } from "@/lib/i18n/provider";
import type { GroupSummary, Teacher } from "@/lib/types";
import { Field } from "./ui-bits";
import { SubmitButton } from "./submit-button";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select } from "./ui/select";
import { displayName } from "@/lib/names";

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
  const [slots, setSlots] = useState(
    group?.slots.length ? group.slots.map((slot) => ({ ...slot, weekday: String(slot.weekday) })) : [{ weekday: "6", start: "09:00", end: "10:30" }],
  );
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
      <div className="grid gap-2">
        <p className="text-sm font-medium">{t("group.slots")}</p>
        {slots.map((slot, index) => (
          <div key={index} className="grid grid-cols-[1.4fr_1fr_1fr_auto] gap-2">
            <Select
              name="weekday"
              value={slot.weekday}
              onChange={(event) => update(index, { weekday: event.target.value })}
            >
              {["0", "1", "2", "3", "4", "5", "6"].map((day) => (
                <option key={day} value={day}>
                  {t(`weekday.${day}`)}
                </option>
              ))}
            </Select>
            <Input name="start_time" type="time" dir="ltr" value={slot.start} onChange={(event) => update(index, { start: event.target.value })} />
            <Input name="end_time" type="time" dir="ltr" value={slot.end} onChange={(event) => update(index, { end: event.target.value })} />
            <Button type="button" variant="ghost" onClick={() => setSlots(slots.filter((_, slotIndex) => slotIndex !== index))}>
              {t("group.removeSlot")}
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={() => setSlots([...slots, { weekday: "1", start: "17:00", end: "18:30" }])}>
          {t("group.addSlot")}
        </Button>
      </div>
      <SubmitButton label={t("group.saveMeta")} pendingLabel={t("common.saving")} />
    </form>
  );

  function update(index: number, patch: Partial<(typeof slots)[number]>) {
    setSlots(slots.map((slot, slotIndex) => (slotIndex === index ? { ...slot, ...patch } : slot)));
  }
}
