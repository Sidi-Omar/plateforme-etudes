import { PrintBrand } from "@/components/center-mark";
import { PrintButton } from "@/components/print-button";
import type { Translator } from "@/lib/i18n/translate";
import {
  ayahsNewlyMemorized,
  gradeStats,
  newlyMemorized,
  portionsToRedo,
  type EvalFact,
  type Portion,
} from "@/modules/quran/evaluation";
import { formatRecitation } from "@/modules/quran/format";
import type { Locale } from "@/lib/i18n/types";

export function hizbNames(eighths: { hizb: number; thumn: number; nameAr: string }[]): Record<number, string> {
  const names: Record<number, string> = {};
  for (const eighth of eighths) {
    if (eighth.thumn === 1) names[eighth.hizb] = eighth.nameAr;
  }
  return names;
}

type HomeLine = { hizb: number; on: string; known: boolean; status: string };

type Block = {
  id: string;
  name: string;
  sessionsHeld: number;
  attended: number;
  facts: EvalFact[];
  home?: HomeLine[];
};

export function PeriodReport({
  title,
  subtitle,
  from,
  to,
  locale,
  t,
  grades,
  blocks,
  groupSessions,
  hizbNames = {},
  brand,
}: {
  title: string;
  subtitle?: string;
  from: string;
  to: string;
  locale: "ar" | "fr";
  t: Translator;
  grades: { id: string; labelFr: string; labelAr: string; value: number }[];
  blocks: Block[];
  groupSessions?: number;
  hizbNames?: Record<number, string>;
  brand?: { name: string; src?: string | null };
}) {
  return (
    <div>
      {brand ? <PrintBrand name={brand.name} src={brand.src} /> : null}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          <p className="text-sm text-muted-foreground" dir="ltr">
            {from} — {to}
          </p>
        </div>
        <PrintButton label={t("report.print")} />
      </div>
      <form className="no-print mb-6 flex flex-col gap-2 card-edu p-4 sm:flex-row sm:items-end" method="get">
        <label className="grid gap-1 text-sm">
          <span>{t("report.from")}</span>
          <input className="rounded-md border border-border bg-background px-3 py-2" type="date" name="from" defaultValue={from} dir="ltr" />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{t("report.to")}</span>
          <input className="rounded-md border border-border bg-background px-3 py-2" type="date" name="to" defaultValue={to} dir="ltr" />
        </label>
        <button className="min-h-11 rounded-md bg-primary px-4 text-sm text-primary-foreground" type="submit">
          {t("report.show")}
        </button>
      </form>
      {groupSessions != null ? (
        <p className="mb-4 text-sm">
          {t("report.groupSessions", { count: groupSessions })}
        </p>
      ) : null}
      {blocks.length === 0 ? <p className="text-sm text-muted-foreground">{t("report.empty")}</p> : null}
      <div className="grid gap-4">
        {blocks.map((block) => (
          <LearnerBlock key={block.id} block={block} from={from} to={to} locale={locale} t={t} grades={grades} hizbNames={hizbNames} />
        ))}
      </div>
    </div>
  );
}

function LearnerBlock({
  block,
  from,
  to,
  locale,
  t,
  grades,
  hizbNames,
}: {
  block: Block;
  from: string;
  to: string;
  locale: "ar" | "fr";
  t: Translator;
  grades: { id: string; labelFr: string; labelAr: string; value: number }[];
  hizbNames: Record<number, string>;
}) {
  const quantity = newlyMemorized(block.facts, from, to);
  const ayahs = ayahsNewlyMemorized(block.facts, from, to);
  const revisions = block.facts
    .filter((fact) => fact.kind === "revision" && fact.on >= from && fact.on <= to)
    .sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
  const home = (block.home ?? []).filter((line) => line.on >= from && line.on <= to);
  const redo = portionsToRedo(block.facts, to);
  const stats = gradeStats(block.facts, from, to);
  const counts = new Map(stats.distribution.map((item) => [item.gradeId, item.count]));
  return (
    <article className="card-edu p-4">
      <h2 className="font-medium">{block.name}</h2>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <Row label={t("report.sessions")} value={`${block.attended} / ${block.sessionsHeld}`} />
        <Row label={t("report.recitations")} value={String(stats.count)} />
        <Row label={t("report.newMemorized")} value={formatQuantity(quantity, ayahs, t)} />
        <Row label={t("report.average")} value={stats.average == null ? t("common.none") : stats.average.toFixed(1)} />
      </dl>
      <h3 className="mt-4 text-sm font-medium">{t("report.revisions")}</h3>
      {revisions.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">{t("report.noRevision")}</p>
      ) : (
        <ul className="mt-1 grid gap-1 text-sm" data-testid="revision-lines">
          {revisions.map((fact) => {
            const grade = grades.find((item) => item.id === fact.gradeId);
            const label = grade ? (locale === "ar" ? grade.labelAr : grade.labelFr) : "";
            return (
              <li key={fact.id} className="flex flex-wrap justify-between gap-2">
                <span>{locale === "ar" ? <bdi dir="rtl">{formatRecitation(fact.portion, label, locale)}</bdi> : formatRecitation(fact.portion, label, locale)}</span>
                <span className="text-muted-foreground" dir="ltr">
                  {fact.on}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <h3 className="mt-4 text-sm font-medium">{t("home.notesTitle")}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t("home.separate")}</p>
      {home.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">{t("home.noNotes")}</p>
      ) : (
        <ul className="mt-1 grid gap-1 text-sm" data-testid="home-lines">
          {home.map((line) => (
            <li key={`${line.on}-${line.hizb}-${line.status}`}>
              {t("report.hizb", { n: line.hizb })}
              {hizbNames[line.hizb] ? <span className="mx-2">{hizbNames[line.hizb]}</span> : null}
              {" · "}
              {t(line.known ? "home.known" : "home.review")}
              {" · "}
              {t(`home.status.${line.status}`)}
              {" · "}
              {t("home.mark")}
              <span className="ms-2 text-muted-foreground" dir="ltr">
                {line.on}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-4 text-sm font-medium">{t("report.distribution")}</h3>
      <ul className="mt-2 grid gap-1 text-sm">
        {grades.map((grade) => (
          <li key={grade.id} className="flex justify-between gap-3">
            <span>{locale === "ar" ? grade.labelAr : grade.labelFr}</span>
            <span>{counts.get(grade.id) ?? 0}</span>
          </li>
        ))}
      </ul>
      <h3 className="mt-4 text-sm font-medium">{t("report.redo")}</h3>
      {redo.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">{t("report.noRedo")}</p>
      ) : (
        <ul className="mt-1 grid gap-1 text-sm">
          {redo.map((portion, index) => (
            <li key={index}>{locale === "ar" ? <bdi dir="rtl">{formatPortion(portion, locale, t)}</bdi> : formatPortion(portion, locale, t)}</li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/60 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function formatQuantity(quantity: { hizbs: number; eighths: number; sixteenths: number }, ayahs: number, t: Translator) {
  const parts = [
    quantity.hizbs ? t("report.hizbs", { n: quantity.hizbs }) : "",
    quantity.eighths ? t("report.eighths", { n: quantity.eighths }) : "",
    quantity.sixteenths ? t("report.sixteenths", { n: quantity.sixteenths }) : "",
  ].filter(Boolean);
  const athman = parts.length ? parts.join(" + ") : t("report.noneQuantity");
  return ayahs ? `${athman} · ${t("report.ayahCount", { n: ayahs })}` : athman;
}

function formatPortion(portion: Portion, locale: Locale, t: Translator) {
  return formatRecitation(portion, t("report.redo"), locale);
}
