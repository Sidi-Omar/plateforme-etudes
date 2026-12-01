import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { HizbEntry } from "@/components/hizb-entry";
import { HizbMap } from "@/components/hizb-map";
import { ErrorNote } from "@/components/ui-bits";
import { formatDate } from "@/lib/core/dates";
import { displayName } from "@/lib/names";
import { coveredSixteenths, currentHizb, hizbBoard } from "@/modules/quran/board";
import { rememberedCut, type Portion, type VersePortion } from "@/modules/quran/evaluation";
import { formatRecitation, recitationGrade } from "@/modules/quran/format";
import { revisionDraft, revisionMap } from "@/modules/quran/revision";
import { revisionDelayDays } from "@/server/center-config";
import { getGroup, getLearner, loadMushaf, requireProfile, sessionSheet } from "@/server/queries";

const BACK =
  "mb-4 inline-flex min-h-11 items-center gap-1 rounded-md border border-border bg-card px-3 text-sm text-foreground no-underline";

function lineOf(portion: Portion, labelFr: string, labelAr: string, locale: "fr" | "ar") {
  return formatRecitation(portion, recitationGrade(labelFr, labelAr, locale), locale);
}

function RecitationLine({ text, locale, className }: { text: string; locale: "fr" | "ar"; className: string }) {
  return <p className={className}>{locale === "ar" ? <bdi dir="rtl">{text}</bdi> : text}</p>;
}

export default async function LearnerAdvancePage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; date?: string; learner?: string; hizb?: string; error?: string; saved?: string; recite?: string }>;
}) {
  const ctx = await requireProfile();
  const query = await searchParams;
  const groupId = query.group ?? "";
  const date = query.date || ctx.today.iso;
  const learnerId = query.learner ?? "";
  if (!groupId || !learnerId) notFound();
  const [roster, learner, group] = await Promise.all([sessionSheet(groupId, date), getLearner(learnerId), getGroup(groupId)]);
  const row = roster?.learners.find((item) => item.id === learnerId);
  if (!roster || !row || !learner) notFound();
  const [mushaf, delayDays] = await Promise.all([loadMushaf(learner.establishmentId), revisionDelayDays(learner.establishmentId)]);
  const cells = hizbBoard(row.progress, row.pace, mushaf ?? undefined);
  const revisionCells = revisionMap(
    cells.map((item) => item.tone === "acquired"),
    row.revisions,
    date,
    delayDays,
  ).map((tone, index) => ({ number: index + 1, tone }));
  const revisionDrafts = row.todayPassages.flatMap((item) => {
    if (item.kind !== "revision") return [];
    const draft = revisionDraft(item.portion, item.gradeId, item.comment);
    return draft ? [draft] : [];
  });
  const hizb = Number(query.hizb);
  const opened = Number.isInteger(hizb) && hizb >= 1 && hizb <= 60;
  const base = `/sessions/learner?group=${groupId}&date=${date}&learner=${learnerId}`;
  const cancelled = Boolean(roster.session?.cancelled);
  const acquired = cells.filter((cell) => cell.tone === "acquired").length;
  const current = currentHizb(cells);
  const showForm = !cancelled && (query.recite === "1" || opened);
  const formHizb = opened ? hizb : current;
  const cell = cells.find((item) => item.number === formHizb);
  const sessionHref = `/sessions?group=${groupId}&date=${date}`;
  const circleName = group ? displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale) : "";
  const name = displayName(learner, ctx.locale);
  const cut = rememberedCut(row.recitations, row.pace);
  const history = [...row.recitations].reverse();
  const latest = history[0] ?? null;
  const lastVerseRow = history.find((record) => record.portion.mode === "verse");
  const lastVerse = lastVerseRow
    ? { portion: lastVerseRow.portion as VersePortion, validates: lastVerseRow.validates }
    : null;
  const summary = ctx.t(acquired === 1 ? "advance.summaryOne" : "advance.summary", { n: acquired, hizb: current });

  return (
    <div>
      <Link href={showForm ? base : sessionHref} className={BACK} data-testid="advance-back">
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {ctx.t("chrome.back")}
      </Link>
      <ErrorNote code={query.error} t={ctx.t} />
      {query.saved ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("advance.saved")}</p> : null}
      <h1 data-testid="sheet-learner-name" className="text-2xl font-semibold text-foreground">
        {name}
      </h1>
      <p className="mb-4 text-sm text-muted-foreground">{circleName}</p>
      {showForm ? (
        <HizbEntry
          groupId={groupId}
          date={date}
          learnerId={learnerId}
          grades={roster.grades}
          kinds={roster.kinds}
          eighths={mushaf?.eighths ?? []}
          cut={cut}
          hizb={formHizb}
          coveredSixteenths={[...coveredSixteenths(row.progress, mushaf ?? undefined)]}
          defaultKind={cell?.tone === "acquired" ? "revision" : "new"}
          surahs={mushaf?.surahs}
          lastVerse={lastVerse}
          cells={cells.map((item) => ({ number: item.number, tone: item.tone }))}
          revisionCells={revisionCells}
          revisionDrafts={revisionDrafts}
          focusRevisionHizb={cell?.tone === "acquired" ? formHizb : null}
        />
      ) : (
        <div data-testid="learner-advance" className="grid gap-4">
          <p data-testid="advance-summary" className="text-sm text-foreground">
            {summary}
          </p>
          <section data-testid="last-recitation" className="card-edu p-4">
            <h2 className="text-sm font-medium text-primary">{ctx.t("advance.last")}</h2>
            {latest ? (
              <div className="mt-2">
                <p className="text-xs text-muted-foreground">{formatDate(latest.on, ctx.locale)}</p>
                <RecitationLine
                  text={lineOf(latest.portion, latest.labelFr, latest.labelAr, ctx.locale)}
                  locale={ctx.locale}
                  className={redoClass(latest.validates)}
                />
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{ctx.t("advance.none")}</p>
            )}
          </section>
          {cancelled ? (
            <p className="text-sm text-muted-foreground">{ctx.t("session.statusCancelled")}</p>
          ) : (
            <Link href={`${base}&recite=1`} data-testid="recite-button" className="flex min-h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-white no-underline">
              {ctx.t("advance.recite")}
            </Link>
          )}
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-[#1F8F7E]" />{ctx.t("advance.acquired")}</span>
            <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-[#F3E6C4]" />{ctx.t("advance.started")}</span>
            <span className="inline-flex items-center gap-1"><i className="size-3 rounded-sm bg-muted" />{ctx.t("advance.empty")}</span>
          </div>
          <HizbMap
            cells={cells}
            hrefFor={(number) => (cancelled ? base : `${base}&hizb=${number}`)}
            labelFor={(item) => {
              const tone = ctx.t(item.tone === "acquired" ? "advance.acquired" : item.tone === "started" ? "advance.started" : "advance.empty");
              return `${ctx.t("sheet.hizbOf", { n: item.number })} · ${tone}`;
            }}
          />
          <section data-testid="recitation-history" className="grid gap-2">
            <h2 className="text-sm font-medium text-primary">{ctx.t("advance.history")}</h2>
            {history.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("advance.none")}</p> : null}
            <ul className="grid gap-2">
              {history.map((record, index) => (
                <li key={`${record.on}-${index}`}>
                  <p className="text-xs text-muted-foreground">{formatDate(record.on, ctx.locale)}</p>
                  <RecitationLine
                    text={lineOf(record.portion, record.labelFr, record.labelAr, ctx.locale)}
                    locale={ctx.locale}
                    className={redoClass(record.validates)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

function redoClass(validates: boolean) {
  return validates
    ? "mt-1 text-sm text-foreground"
    : "mt-1 rounded-lg bg-[#FFF1E6] px-3 py-2 text-sm text-[#C2410C]";
}
