"use client";

import { useState } from "react";
import { saveSessionSheet } from "@/server/actions/sessions";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { displayName } from "@/lib/names";

type Missing = { id: string; fullName: string; fullNameAr: string };

/**
 * 1.6.2: learners whose answer for the session is still missing, first on the sheet. One question at a time:
 * « Absent ? » — yes marks the absence; no asks « A récité ? » — no marks « présent, n'a pas récité », yes opens the
 * learner's recitation entry (new or revision, portion and grade). Several recitations stay possible there.
 */
export function CompletionWizard({ groupId, date, learners }: { groupId: string; date: string; learners: Missing[] }) {
  const { t } = useI18n();
  if (!learners.length) return null;
  return (
    <section className="mb-4 rounded-lg border border-warning/50 bg-warning/5" data-testid="completion-wizard">
      <h2 className="border-b border-warning/30 px-3 py-2 text-sm font-semibold text-warning sm:text-base">
        {t("wizard.title", { n: learners.length })}
      </h2>
      <p className="px-3 pt-1.5 text-xs text-muted-foreground">{t("wizard.hint")}</p>
      <ul className="divide-y divide-border">
        {learners.map((learner) => (
          <WizardRow key={learner.id} groupId={groupId} date={date} learner={learner} />
        ))}
      </ul>
    </section>
  );
}

function WizardRow({ groupId, date, learner }: { groupId: string; date: string; learner: Missing }) {
  const { t, locale } = useI18n();
  const [step, setStep] = useState<"absent" | "recited">("absent");
  const hidden = (intent: string) => (
    <>
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="group_id" value={groupId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="learner_id" value={learner.id} />
    </>
  );
  const yes = "min-h-8 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground";
  const no = "min-h-8 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground";
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2" data-testid="wizard-learner">
      <Link href={`/learners/${learner.id}`} className="min-w-0 flex-1 truncate text-sm font-medium text-primary no-underline">{displayName(learner, locale)}</Link>
      <span className="text-xs text-muted-foreground" data-testid="wizard-question">
        {step === "absent" ? t("wizard.absent") : t("wizard.recited")}
      </span>
      {step === "absent" ? (
        <span className="flex gap-1.5">
          <form action={saveSessionSheet}>
            <input type="hidden" name="intent" value="attendance" />
            <input type="hidden" name="group_id" value={groupId} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="learner_ids" value={learner.id} />
            <input type="hidden" name={`status_${learner.id}`} value="absent" />
            <button type="submit" className={yes} data-testid="wizard-absent-yes">
              {t("wizard.yes")}
            </button>
          </form>
          <button type="button" className={no} onClick={() => setStep("recited")} data-testid="wizard-absent-no">
            {t("wizard.no")}
          </button>
        </span>
      ) : (
        <span className="flex gap-1.5">
          <form action={saveSessionSheet}>
            {hidden("recite")}
            <button type="submit" className={yes} data-testid="wizard-recited-yes">
              {t("wizard.yes")}
            </button>
          </form>
          <form action={saveSessionSheet}>
            {hidden("no_recitation")}
            <button type="submit" className={no} data-testid="wizard-recited-no">
              {t("wizard.no")}
            </button>
          </form>
        </span>
      )}
    </li>
  );
}
