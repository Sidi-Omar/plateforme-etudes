"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import { displayName } from "@/lib/names";
import type { FinanceSummary, FinanceTier, FinanceLearner } from "@/lib/core/finance-summary";
import { Select } from "@/components/ui/select";

/** Tiny triangle of 1.2.3: folded it looks toward the other side (right in French, left in Arabic), unfolded it looks down. */
function Triangle({ open }: { open: boolean }) {
  const { locale } = useI18n();
  const rotation = open ? "rotate-90" : locale === "ar" ? "rotate-180" : "";
  return (
    <svg viewBox="0 0 10 10" width={9} height={9} className={`transition-transform ${rotation}`} aria-hidden>
      <path d="M2 1 L8 5 L2 9 Z" fill="currentColor" />
    </svg>
  );
}

function Fold({
  id,
  title,
  figure,
  ink,
  tint,
  initial = false,
  children,
}: {
  id: string;
  title: string;
  figure: string;
  ink: string;
  tint: string;
  initial?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(initial);
  return (
    <section className="overflow-hidden rounded-2xl bg-card shadow-sm" data-testid={`finance-${id}`} data-open={open ? "1" : "0"}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={`${title} · ${t(open ? "synth.fold" : "synth.unfold")}`}
        data-testid={`finance-toggle-${id}`}
        className="flex w-full items-center gap-2 bg-transparent px-3 py-2.5 text-start text-[15px] font-bold text-primary"
      >
        <span className="inline-flex shrink-0 text-muted-foreground">
          <Triangle open={open} />
        </span>
        <span className="min-w-0 flex-1">{title}</span>
        <span className="shrink-0 rounded-full px-2 py-0.5 text-[13px] font-bold" style={{ background: tint, color: ink }}>
          {figure}
        </span>
      </button>
      {open ? children : null}
    </section>
  );
}

function Name({ learner }: { learner: FinanceLearner }) {
  const { locale } = useI18n();
  return (
    <Link href={`/learners/${learner.id}`} prefetch={false} className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-primary">
      {displayName({ fullName: learner.fullName, fullNameAr: learner.fullNameAr }, locale)}
    </Link>
  );
}

export function FinanceSummaryView({
  summary,
  tiers,
  monthNames,
  amounts,
}: {
  summary: FinanceSummary;
  tiers: FinanceTier[];
  /** Month labels already formatted on the server, by "year-month". */
  monthNames: Record<string, string>;
  /** Amounts already formatted on the server: remainders by learner id, tier amounts by tier id. */
  amounts: Record<string, string>;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(true);
  const tierName = (tier: FinanceTier) => (locale === "ar" ? tier.labelAr?.trim() || tier.labelFr : tier.labelFr);
  return (
    <section id="finance-summary" className="mb-6 scroll-mt-44 rounded-2xl bg-muted p-3" data-testid="finance-summary" data-open={open ? "1" : "0"}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        data-testid="finance-toggle"
        className="flex w-full items-center gap-2 bg-transparent text-start"
      >
        <span className="inline-flex shrink-0 text-muted-foreground">
          <Triangle open={open} />
        </span>
        <h2 className="min-w-0 flex-1 text-base font-bold text-primary">{t("finance.title")}</h2>
        <span className="text-[13px] text-muted-foreground">{t("finance.base", { n: summary.total })}</span>
      </button>
      {open ? (
        <div className="mt-3 grid gap-2.5">
          <Fold id="uptodate" title={t("finance.upToDate")} figure={`${summary.upToDatePct} % · ${summary.upToDate.length}`} ink="var(--excellent)" tint="var(--excellent-soft)">
            {summary.upToDate.length === 0 ? (
              <p className="border-t border-border px-3 py-2 text-sm text-muted-foreground">{t("synth.empty")}</p>
            ) : (
              <ul>
                {summary.upToDate.map((learner) => (
                  <li key={learner.id} className="flex min-w-0 items-center gap-2 border-t border-border px-3 py-2" data-testid="finance-row">
                    <Name learner={learner} />
                  </li>
                ))}
              </ul>
            )}
          </Fold>
          <Fold id="late" title={t("finance.late")} figure={`${summary.latePct} % · ${summary.late.length}`} ink="var(--danger)" tint="var(--danger-soft)">
            {summary.late.length === 0 ? (
              <p className="border-t border-border px-3 py-2 text-sm text-muted-foreground">{t("synth.empty")}</p>
            ) : (
              <ul>
                {summary.late.map((learner) => (
                  <li key={learner.id} className="grid gap-0.5 border-t border-border px-3 py-2" data-testid="finance-row">
                    <span className="flex min-w-0 items-center gap-2">
                      <Name learner={learner} />
                      <span className="shrink-0 text-[13px] font-bold text-danger">{amounts[learner.id]}</span>
                    </span>
                    <span className="text-[12.5px] text-muted-foreground">
                      {t("finance.months", { n: learner.months.length })} : {learner.months.map((m) => monthNames[`${m.year}-${m.month}`]).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Fold>
          <Fold id="types" title={t("finance.byType")} figure={String(summary.byType.length)} ink="var(--accent-foreground)" tint="var(--accent)">
            <div id="finance-types" className="grid gap-2 border-t border-border p-2.5">
              <p className="px-0.5 text-[12.5px] text-muted-foreground">
                {t("finance.typeHint")}{" "}
                <Link href="/center?tab=config#fee-types" prefetch={false} className="text-primary">
                  {t("finance.manageTypes")}
                </Link>
              </p>
              {summary.byType.map((group) => (
                <TypeBlock
                  key={group.key}
                  title={
                    group.tier
                      ? `${tierName(group.tier)} · ${amounts[`tier:${group.tier.id}`]}`
                      : t(group.key === "household" ? "finance.household" : "finance.custom")
                  }
                  pct={group.pct}
                  learners={group.learners}
                  tiers={tiers}
                  household={group.key === "household"}
                  tierName={tierName}
                />
              ))}
            </div>
          </Fold>
        </div>
      ) : null}
    </section>
  );
}

function TypeBlock({
  title,
  pct,
  learners,
  tiers,
  household,
  tierName,
}: {
  title: string;
  pct: number;
  learners: FinanceLearner[];
  tiers: FinanceTier[];
  household: boolean;
  tierName: (tier: FinanceTier) => string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-card" data-testid="finance-type">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 bg-transparent px-2.5 py-2 text-start text-sm font-semibold text-primary"
      >
        <span className="inline-flex shrink-0 text-muted-foreground">
          <Triangle open={open} />
        </span>
        <span className="min-w-0 flex-1 break-words">{title}</span>
        <span className="shrink-0 text-[13px] font-bold text-accent-foreground">
          {pct} % · {learners.length}
        </span>
      </button>
      {open ? (
        learners.length === 0 ? (
          <p className="border-t border-border px-2.5 py-2 text-sm text-muted-foreground">{t("synth.empty")}</p>
        ) : (
          <ul>
            {learners.map((learner) => (
              <li key={learner.id} className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border px-2.5 py-1.5" data-testid="finance-type-row">
                <Name learner={learner} />
                {household ? (
                  <span className="text-[12.5px] text-muted-foreground">{t("finance.householdHint")}</span>
                ) : (
                  <TypeSelect learner={learner} tiers={tiers} tierName={tierName} />
                )}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}

function TypeSelect({ learner, tiers, tierName }: { learner: FinanceLearner; tiers: FinanceTier[]; tierName: (tier: FinanceTier) => string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = busy;
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <Select
        name="fee_tier_id"
        defaultValue={learner.feeTierId ?? ""}
        aria-label={t("finance.typeOf")}
        data-testid="fee-type-select"
        disabled={pending}
        inline className="min-h-10 max-w-40 px-1.5 text-[13px]"
        onChange={(event) => {
          const feeTierId = event.target.value;
          setFailed(false);
          setBusy(true);
          fetch("/payments/fee-type", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: learner.id, feeTierId }),
          })
            .then((response) => response.json().catch(() => ({ ok: false })))
            .then((result: { ok?: boolean }) => {
              if (!result.ok) setFailed(true);
            })
            .catch(() => setFailed(true))
            .finally(() => {
              setBusy(false);
              start(() => router.refresh());
            });
        }}
      >
        <option value="">{t("config.customFee")}</option>
        {tiers.map((tier) => (
          <option key={tier.id} value={tier.id}>
            {tierName(tier)}
          </option>
        ))}
      </Select>
      {pending ? <span className="text-[12px] text-muted-foreground">{t("common.saving")}</span> : null}
      {failed ? <span className="text-[12px] text-danger" role="alert">{t("finance.typeFailed")}</span> : null}
    </span>
  );
}
