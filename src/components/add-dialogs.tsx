"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { displayName } from "@/lib/names";
import type { Guardian } from "@/lib/types";
import { saveTeacher } from "@/server/actions/staff";
import { LearnerForm, type FeeOption } from "./learner-form";
import { SubmitButton } from "./submit-button";
import { Field } from "./ui-bits";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Input } from "./ui/input";
import { Select } from "./ui/select";

/** 1.4.3: same look as PrimaryLink (« + Nouveau… »), but opens the add pop-up. */
const TRIGGER =
  "inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
const WIDE = "w-[min(100%-2rem,42rem)] max-h-[90dvh] overflow-y-auto";

type Center = { id: string; name: string; nameAr: string | null };

/** 1.4.3: unified add pop-up for learners (child / adult): required block + folded complementary block. */
export function AddLearnerDialog({
  label,
  shortLabel,
  guardians,
  today,
  establishments,
  circles,
  fees,
}: {
  label: string;
  /** 1.6.7: compact trigger (« + جديد », 32 px); `label` stays the accessible name and the dialog title. */
  shortLabel?: string;
  guardians: Guardian[];
  today: string;
  establishments: Center[];
  circles: Center[];
  fees: FeeOption[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={shortLabel ? "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90" : TRIGGER}
        aria-label={shortLabel ? label : undefined}
        data-testid="add-learner"
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        {shortLabel ?? label}
      </DialogTrigger>
      <DialogContent className={WIDE} aria-describedby={undefined}>
        <DialogHeader className="pe-8">
          <DialogTitle className="text-primary">{label}</DialogTitle>
        </DialogHeader>
        <LearnerForm guardians={guardians} today={today} establishments={establishments} circles={circles} fees={fees} />
      </DialogContent>
    </Dialog>
  );
}

/** 1.4.3: add pop-up for teachers and staff. Only the Arabic name is required for now. */
export function AddTeacherDialog({ establishments, demo, shortLabel }: { establishments: Center[]; demo: boolean; shortLabel?: string }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const label = t("teacher.add");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={shortLabel ? "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90" : TRIGGER}
        aria-label={shortLabel ? label : undefined}
        data-testid="add-teacher"
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        {shortLabel ?? label}
      </DialogTrigger>
      <DialogContent className={WIDE}>
        <DialogHeader className="pe-8">
          <DialogTitle className="text-primary">{label}</DialogTitle>
          <DialogDescription>{t("teacher.requiredNote")}</DialogDescription>
        </DialogHeader>
        <form action={saveTeacher} className="grid gap-5" data-testid="teacher-form">
          {establishments.length === 1 ? <input type="hidden" name="establishment_id" value={establishments[0].id} /> : null}
          <section className="grid gap-4">
            <h3 className="text-sm font-semibold text-primary">{t("form.required")}</h3>
            {establishments.length > 1 ? (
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
            <Field label={t("common.nameAr")}>
              <Input name="full_name_ar" dir="rtl" required />
            </Field>
          </section>
          <details className="group rounded-lg border border-border bg-card" data-testid="teacher-extra">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold text-primary">
              <span>{t("form.extra")}</span>
              <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="grid gap-4 border-t border-border p-3 sm:grid-cols-2">
              <Field label={`${t("common.name")} · ${t("common.optional")}`}>
                <Input name="full_name" dir="ltr" />
              </Field>
              <Field label={`${t("common.phone")} · ${t("common.optional")}`}>
                <Input name="phone" dir="ltr" />
              </Field>
              <Field label={t("teacher.duty")}>
                <Input name="duty" list="staff-duties" defaultValue={locale === "ar" ? "أستاذ" : "Professeur"} />
                <datalist id="staff-duties">
                  <option value="أستاذ" />
                  <option value="Professeur" />
                  <option value="مراقب" />
                  <option value="Surveillant" />
                  <option value="متدرب" />
                  <option value="Apprenti" />
                </datalist>
              </Field>
              <div className="grid gap-1.5 sm:col-span-2">
                <Field label={`${t("common.email")} · ${t("common.optional")}`}>
                  <Input name="email" type="email" dir="ltr" />
                </Field>
                <p className="text-xs text-muted-foreground">{t("teacher.emailAccount")}</p>
              </div>
              {demo ? (
                <div className="grid gap-1.5 sm:col-span-2">
                  <Field label={`${t("teacher.password")} · ${t("common.optional")}`}>
                    <Input name="password" type="text" dir="ltr" autoComplete="off" />
                  </Field>
                  <p className="text-xs text-muted-foreground">{t("teacher.passwordHint")}</p>
                </div>
              ) : null}
            </div>
          </details>
          <div className="flex flex-wrap justify-end gap-2">
            <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
