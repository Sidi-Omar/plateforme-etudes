"use client";

import { useState } from "react";
import { saveLearner } from "@/server/actions/learners";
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
import { ChevronDown } from "lucide-react";
import { DEFAULT_MONTHLY_FEE, standardFee } from "@/lib/fee-default";


export function LearnerForm({
  learner,
  guardians,
  today,
  establishments = [],
  circles = [],
  fees = [],
  initialKind,
}: {
  learner?: Learner;
  guardians: Guardian[];
  today: string;
  establishments?: { id: string; name: string; nameAr: string | null }[];
  /** Teacher creating a learner: the circles he teaches. The circle is optional. */
  circles?: { id: string; name: string; nameAr: string | null }[];
  /** Named fees of the centres (EX-06): choosing one fills the monthly fee. */
  fees?: FeeOption[];
  /** 1.4.3: kind preselected by the « add » pop-up. */
  initialKind?: "child" | "adult";
}) {
  const { t, locale } = useI18n();
  const creating = !learner;
  const [kind, setKind] = useState<"child" | "adult">(learner?.kind ?? initialKind ?? "child");
  const [billing, setBilling] = useState(learner?.billingMode ?? "individual");
  const [status, setStatus] = useState(learner?.status ?? "active");
  const [center, setCenter] = useState(learner?.establishmentId ?? establishments[0]?.id ?? "");
  const [guardianMode, setGuardianMode] = useState(learner?.guardianId ? "existing" : "new");
  // 1.4.3: « already has memorised hizbs » is checked by default for a new learner.
  const [hasHizbs, setHasHizbs] = useState(creating ? true : (learner?.acquiredHizbs ?? 0) > 0);
  const [hizbs, setHizbs] = useState(learner?.acquiredHizbs != null && learner.acquiredHizbs > 0 ? String(learner.acquiredHizbs) : "");
  const [direction, setDirection] = useState<"desc" | "asc">(learner?.acquiredDirection === "asc" ? "asc" : "desc");
  const centerFees = center ? fees.filter((fee) => fee.establishmentId === center) : fees;
  const standard = creating ? standardFee(centerFees) : null;
  const centerName = (item: { name: string; nameAr: string | null }) =>
    displayName(item, locale);
  // Adults have no guardian block, unless one is already linked (kept so editing never drops it).
  const showGuardian = kind === "child" || Boolean(learner?.guardianId);

  return (
    <form action={saveLearner} className="grid gap-5" data-testid="learner-form">
      {learner ? <input type="hidden" name="id" value={learner.id} /> : null}
      {learner ? <input type="hidden" name="establishment_id" value={learner.establishmentId} /> : null}
      {!learner && establishments.length === 1 ? <input type="hidden" name="establishment_id" value={establishments[0].id} /> : null}
      <input type="hidden" name="kind" value={kind} />

      <section className="grid gap-4" data-testid="learner-required">
        <h3 className="text-sm font-semibold text-primary">{t("form.required")}</h3>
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
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("learner.kindLabel")}>
          {(["child", "adult"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              aria-pressed={kind === value}
              className={`min-h-11 rounded-md border px-3 py-2 text-sm font-medium ${kind === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
            >
              {t(value === "child" ? "learner.child" : "learner.adult")}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("common.nameAr")}>
            <Input name="full_name_ar" dir="rtl" required={creating} defaultValue={learner?.fullNameAr} />
          </Field>
          <Field label={t("common.gender")}>
            <Select name="gender" required defaultValue={learner?.gender ?? ""}>
              {creating ? (
                <option value="" disabled>
                  —
                </option>
              ) : null}
              <option value="male">{t("gender.male")}</option>
              <option value="female">{t("gender.female")}</option>
            </Select>
          </Field>
        </div>
        <div className="grid gap-3 rounded-lg border border-border bg-card p-3">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={hasHizbs}
              onChange={(event) => setHasHizbs(event.target.checked)}
              data-testid="learner-has-hizbs"
            />
            <span>{t("learner.hasHizbs")}</span>
          </label>
          {hasHizbs ? (
            <div className="grid gap-4 border-s-2 border-primary/30 ps-3 sm:grid-cols-2">
              <Field label={t("learner.hizbCount")}>
                <Input
                  name="acquired_hizbs"
                  type="number"
                  min={0}
                  max={60}
                  dir="ltr"
                  inputMode="numeric"
                  value={hizbs}
                  onChange={(event) => setHizbs(event.target.value)}
                />
              </Field>
              <div className="grid gap-1.5 text-sm">
                <span className="font-medium">{t("learner.memoDirection")}</span>
                <input type="hidden" name="acquired_direction" value={direction} />
                <div className="flex min-h-11 flex-wrap items-stretch rounded-md border border-border bg-card p-0.5" data-testid="learner-direction">
                  {(["desc", "asc"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDirection(value)}
                      aria-pressed={direction === value}
                      className={`flex-1 rounded px-2 py-1.5 font-medium ${direction === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                    >
                      {t(value === "desc" ? "learner.fromNas" : "learner.fromFatiha")}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <input type="hidden" name="acquired_hizbs" value="0" />
              <input type="hidden" name="acquired_direction" value={direction} />
            </>
          )}
        </div>
        <FeeField
          key={center}
          fees={centerFees}
          tierId={learner ? (learner.feeTierId ?? null) : (standard?.id ?? null)}
          amount={learner ? (learner.monthlyFeeMad ?? 0) : (standard?.amountMad ?? DEFAULT_MONTHLY_FEE)}
          label={t("learner.fee")}
          tierLabel={t("learner.payment")}
          customLabel={t("config.customFee")}
          locale={locale}
          disabled={billing === "household"}
        />
      </section>

      <details className="group rounded-lg border border-border bg-card" open={!creating} data-testid="learner-extra">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold text-primary">
          <span>{t("form.extra")}</span>
          <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-4 border-t border-border p-3">
          <p className="text-sm text-muted-foreground">{t("learner.nameHint")}</p>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t("common.name")} · ${t("common.optional")}`}>
              <Input name="full_name" dir="ltr" defaultValue={learner?.fullName} />
            </Field>
            <Field label={`${t("learner.birthDate")} · ${t("common.optional")}`}>
              <Input name="birth_date" type="date" dir="ltr" defaultValue={learner?.birthDate ?? ""} />
            </Field>
            <Field label={`${t("common.phone")} · ${t("common.optional")}`}>
              <Input name="phone" dir="ltr" defaultValue={learner?.phone ?? ""} />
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
          {showGuardian ? (
            <fieldset className="grid gap-4 rounded-lg border border-border p-3">
              <legend className="px-1 text-sm font-medium">{t("learner.guardian")} · {t("common.optional")}</legend>
              <p className="text-sm text-muted-foreground">{t("learner.guardianLater")}</p>
              {guardians.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {(["new", "existing"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setGuardianMode(value)}
                      aria-pressed={guardianMode === value}
                      className={`min-h-11 rounded-md border px-3 py-1.5 text-sm ${guardianMode === value ? "border-primary bg-primary/10 text-primary" : "border-border"}`}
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
              ) : null}
              <label className="flex items-start gap-2 text-sm">
                <input name="consent" type="checkbox" className="mt-1 size-5 accent-primary" defaultChecked={learner?.guardianConsent ?? false} />
                <span>{t("learner.consent")} · {t("common.optional")}</span>
              </label>
              <Field label={t("learner.consentAt")}>
                <Input name="consent_at" type="date" dir="ltr" defaultValue={learner?.guardianConsentAt ?? ""} />
              </Field>
            </fieldset>
          ) : (
            <input type="hidden" name="billing_mode" value="individual" />
          )}
          <Field label={t("common.notes")}>
            <Textarea name="notes" defaultValue={learner?.notes ?? ""} />
          </Field>
        </div>
      </details>
      <div className="flex flex-wrap justify-end gap-2">
        <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
      </div>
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
  disabled = false,
}: {
  fees: FeeOption[];
  tierId: string | null;
  amount: number;
  label: string;
  tierLabel: string;
  customLabel: string;
  locale: Locale;
  /** 1.4.3: household billing: the individual fee is not sent (same as before, when it was hidden). */
  disabled?: boolean;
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
            disabled={disabled}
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
        <input type="hidden" name="fee_tier_id" value="" disabled={disabled} />
      )}
      <Field label={label}>
        <Input
          name="monthly_fee"
          type="number"
          min="0"
          step="0.01"
          dir="ltr"
          disabled={disabled}
          value={value}
          readOnly={Boolean(chosen)}
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
    </div>
  );
}
