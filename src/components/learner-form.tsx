"use client";

import { useState } from "react";
import { saveLearner } from "@/server/actions";
import { useI18n } from "@/lib/i18n/provider";
import type { Guardian, Learner } from "@/lib/types";
import type { Locale } from "@/lib/i18n/types";

export type FeeOption = { id: string; establishmentId: string; labelFr: string; labelAr: string | null; amountMad: number };
import { Field } from "./ui-bits";
import { SubmitButton } from "./submit-button";
import { Input } from "./ui/input";
import { Select } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { displayName } from "@/lib/names";
import { defaultTeacherCircle } from "@/lib/teacher-circle";

export function LearnerForm({
  learner,
  guardians,
  today,
  establishments = [],
  circles = [],
  fees = [],
}: {
  learner?: Learner;
  guardians: Guardian[];
  today: string;
  establishments?: { id: string; name: string; nameAr: string | null }[];
  /** Teacher creating a learner: the circles he teaches. The circle is optional. */
  circles?: { id: string; name: string; nameAr: string | null }[];
  /** Named fees of the centres (EX-06): choosing one fills the monthly fee. */
  fees?: FeeOption[];
}) {
  const { t, locale } = useI18n();
  const [kind, setKind] = useState<"child" | "adult">(learner?.kind ?? "child");
  const [billing, setBilling] = useState(learner?.billingMode ?? "individual");
  const [status, setStatus] = useState(learner?.status ?? "active");
  const [center, setCenter] = useState(learner?.establishmentId ?? establishments[0]?.id ?? "");
  const [guardianMode, setGuardianMode] = useState(learner?.guardianId ? "existing" : "new");
  const centerFees = center ? fees.filter((fee) => fee.establishmentId === center) : fees;
  const feeField = (fallback: number) => (
    <FeeField
      fees={centerFees}
      tierId={learner?.feeTierId ?? null}
      amount={learner ? (learner.monthlyFeeMad ?? fallback) : fallback}
      label={t("learner.fee")}
      tierLabel={t("config.feeTier")}
      customLabel={t("config.customFee")}
      locale={locale}
    />
  );
  const centerName = (item: { name: string; nameAr: string | null }) =>
    displayName(item, locale);

  return (
    <form action={saveLearner} className="grid gap-4">
      {learner ? <input type="hidden" name="id" value={learner.id} /> : null}
      {learner ? <input type="hidden" name="establishment_id" value={learner.establishmentId} /> : null}
      {!learner && establishments.length === 1 ? <input type="hidden" name="establishment_id" value={establishments[0].id} /> : null}
      {!learner && establishments.length > 1 ? (
        <Field label={t("establishment.title")}>
          <Select name="establishment_id" value={center} onChange={(event) => setCenter(event.target.value)}>
            {establishments.map((item) => (
              <option key={item.id} value={item.id}>
                {centerName(item)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {!learner && circles.length > 0 ? (
        <Field label={`${t("learner.circle")} · ${t("common.optional")}`}>
          <Select name="group_id" defaultValue={defaultTeacherCircle(circles)}>
            <option value="">{t("common.none")}</option>
            {circles.map((circle) => (
              <option key={circle.id} value={circle.id}>
                {centerName(circle)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-2 gap-2">
        {(["child", "adult"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setKind(value)}
            className={`min-h-11 rounded-md border px-3 py-2 text-sm ${kind === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
          >
            {t(value === "child" ? "learner.child" : "learner.adult")}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{t("learner.nameHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("common.nameAr")}>
          <Input name="full_name_ar" dir="rtl" defaultValue={learner?.fullNameAr} />
        </Field>
        <Field label={t("common.name")}>
          <Input name="full_name" dir="ltr" defaultValue={learner?.fullName} />
        </Field>
        <Field label={t("common.gender")}>
          <Select name="gender" defaultValue={learner?.gender ?? "male"}>
            <option value="male">{t("gender.male")}</option>
            <option value="female">{t("gender.female")}</option>
          </Select>
        </Field>
        <Field label={`${t("learner.birthDate")} · ${t("common.optional")}`}>
          <Input name="birth_date" type="date" dir="ltr" defaultValue={learner?.birthDate ?? ""} />
        </Field>
        <Field label={`${t("common.phone")} · ${t("common.optional")}`}>
          <Input name="phone" dir="ltr" defaultValue={learner?.phone ?? ""} />
        </Field>
        <Field label={t("learner.startingLevel")}>
          <Input name="starting_level" defaultValue={learner?.startingLevel ?? ""} />
        </Field>
        <Field label={t("learner.pace")}>
          <Select name="pace_denominator" defaultValue={String(learner?.paceDenominator ?? 8)}>
            <option value="16">{t("learner.paceSixteenth")}</option>
            <option value="8">{t("learner.paceEighth")}</option>
            <option value="4">{t("learner.paceQuarter")}</option>
          </Select>
        </Field>
        <Field label={`${t("learner.enrollment")} · ${t("common.optional")}`}>
          <Input name="enrollment_date" type="date" dir="ltr" defaultValue={learner?.enrollmentDate ?? today} />
        </Field>
        <Field label={t("common.status")}>
          <Select name="status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
            <option value="active">{t("learner.active")}</option>
            <option value="paused">{t("learner.paused")}</option>
            <option value="withdrawn">{t("learner.withdrawn")}</option>
          </Select>
        </Field>
        {status === "withdrawn" ? (
          <Field label={t("learner.leftOn")}>
            <Input name="left_on" type="date" dir="ltr" defaultValue={learner?.leftOn ?? today} />
          </Field>
        ) : null}
      </div>
      <fieldset className="grid gap-4 card-edu p-4">
        <legend className="px-1 text-sm font-medium">{t("learner.guardian")} · {t("common.optional")}</legend>
        <p className="text-sm text-muted-foreground">{t("learner.guardianLater")}</p>
        {guardians.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {(["new", "existing"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setGuardianMode(value)}
                className={`min-h-11 rounded-md border px-3 py-1.5 text-sm ${guardianMode === value ? "border-primary bg-primary/10" : "border-border"}`}
              >
                {t(value === "new" ? "learner.guardianNew" : "learner.guardianExisting")}
              </button>
            ))}
          </div>
        ) : null}
        {guardianMode === "existing" && guardians.length > 0 ? (
          <Field label={t("learner.guardian")}>
            <Select name="guardian_id" defaultValue={learner?.guardianId ?? ""}>
              <option value="">{t("common.none")}</option>
              {guardians.map((guardian) => (
                <option key={guardian.id} value={guardian.id}>
                  {displayName(guardian, locale)}
                  {guardian.phone ? ` · ${guardian.phone}` : ""}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {learner?.guardianId ? <input type="hidden" name="guardian_id" value={learner.guardianId} /> : null}
            <Field label={t("common.nameAr")}>
              <Input name="guardian_full_name_ar" dir="rtl" defaultValue={learner?.guardianNameAr ?? ""} />
            </Field>
            <Field label={t("common.name")}>
              <Input name="guardian_full_name" dir="ltr" defaultValue={learner?.guardianName ?? ""} />
            </Field>
            <Field label={t("common.phone")}>
              <Input name="guardian_phone" dir="ltr" defaultValue="" />
            </Field>
          </div>
        )}
        <Field label={t("learner.billing")}>
          <Select name="billing_mode" value={billing} onChange={(event) => setBilling(event.target.value as typeof billing)}>
            <option value="individual">{t("learner.individual")}</option>
            <option value="household">{t("learner.household")}</option>
          </Select>
        </Field>
        {billing === "household" ? (
          <Field label={t("learner.householdFee")}>
            <Input name="household_fee" type="number" min="0" step="0.01" dir="ltr" defaultValue={learner?.householdFeeMad ?? ""} />
          </Field>
        ) : (
          feeField(learner?.monthlyFeeMad ?? 0)
        )}
        <label className="flex items-start gap-2 text-sm">
          <input name="consent" type="checkbox" className="mt-1 size-5" defaultChecked={learner?.guardianConsent ?? false} />
          <span>{t("learner.consent")} · {t("common.optional")}</span>
        </label>
        <Field label={t("learner.consentAt")}>
          <Input name="consent_at" type="date" dir="ltr" defaultValue={learner?.guardianConsentAt ?? ""} />
        </Field>
      </fieldset>
      <Field label={t("common.notes")}>
        <Textarea name="notes" defaultValue={learner?.notes ?? ""} />
      </Field>
      <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
    </form>
  );
}

/** Monthly fee with the centre's named fees (EX-06.3): a named fee fills the amount automatically. */
function FeeField({
  fees,
  tierId,
  amount,
  label,
  tierLabel,
  customLabel,
  locale,
}: {
  fees: FeeOption[];
  tierId: string | null;
  amount: number;
  label: string;
  tierLabel: string;
  customLabel: string;
  locale: Locale;
}) {
  const known = fees.some((fee) => fee.id === tierId);
  const [tier, setTier] = useState(known && tierId ? tierId : "");
  const [value, setValue] = useState(String(amount));
  const chosen = fees.find((fee) => fee.id === tier) ?? null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fees.length > 0 ? (
        <Field label={tierLabel}>
          <Select
            name="fee_tier_id"
            value={tier}
            onChange={(event) => {
              setTier(event.target.value);
              const fee = fees.find((item) => item.id === event.target.value);
              if (fee) setValue(String(fee.amountMad));
            }}
          >
            <option value="">{customLabel}</option>
            {fees.map((fee) => (
              <option key={fee.id} value={fee.id}>
                {(locale === "ar" ? fee.labelAr || fee.labelFr : fee.labelFr) + ` · ${fee.amountMad} MAD`}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="fee_tier_id" value="" />
      )}
      <Field label={label}>
        <Input
          name="monthly_fee"
          type="number"
          min="0"
          step="0.01"
          dir="ltr"
          value={value}
          readOnly={Boolean(chosen)}
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
    </div>
  );
}
