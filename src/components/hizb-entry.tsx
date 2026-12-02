"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { saveSessionSheet } from "@/server/actions/sessions";
import { useI18n } from "@/lib/i18n/provider";
import { localsFromSixteenths } from "@/modules/quran/board";
import { shiftHizb } from "@/modules/quran/circle";
import { portionFromParts, type RecitationCut, type VersePortion } from "@/modules/quran/evaluation";
import { formatHizbPosition } from "@/modules/quran/format";
import type { AyahPoint, Eighth } from "@/modules/quran/progress";
import { SURAHS, type Surah } from "@/modules/quran/reference";
import { portionsFor, type RevisionDraft, type RevisionTone } from "@/modules/quran/revision";
import { defaultStart, hizbOfPoint, hizbStart, verseCount } from "@/modules/quran/verse-picker";
import { HizbCircle } from "./hizb-circle";
import { RevisionPanel } from "./revision-panel";
import { SubmitButton } from "./submit-button";
import { Field } from "./ui-bits";
import { Textarea } from "./ui/textarea";
import { Select } from "@/components/ui/select";

type Grade = { id: string; labelFr: string; labelAr: string; validates: boolean; value: number };
type Kind = { code: string; labelFr: string; labelAr: string };

const NEW_CUT_LABEL = {
  16: "advance.sixteenth",
  8: "advance.eighth",
  4: "advance.quarter",
  verse: "advance.verses",
} as const;

export function HizbEntry({
  groupId,
  date,
  learnerId,
  grades,
  kinds,
  eighths,
  cut,
  hizb,
  coveredSixteenths = [],
  defaultKind,
  surahs = SURAHS,
  lastVerse = null,
  cells = [],
  revisionCells = [],
  revisionDrafts = [],
  focusRevisionHizb = null,
}: {
  groupId: string;
  date: string;
  learnerId: string;
  grades: Grade[];
  kinds: Kind[];
  eighths: Eighth[];
  cut: RecitationCut;
  hizb: number;
  coveredSixteenths?: number[];
  defaultKind: "new" | "revision";
  surahs?: Surah[];
  lastVerse?: { portion: VersePortion; validates: boolean } | null;
  /** 1.2.2b: tone of each of the 60 hizbs, for the direct hizb choice. */
  cells?: PickCell[];
  revisionCells?: { number: number; tone: RevisionTone }[];
  revisionDrafts?: RevisionDraft[];
  focusRevisionHizb?: number | null;
}) {
  const { t, locale } = useI18n();
  const [viewHizb, setViewHizb] = useState(hizb);
  const [chosen, setChosen] = useState<RecitationCut>(cut);
  // 1.2.3: several parts can be picked; a second tap on a part removes it.
  const [picked, setPicked] = useState<number[]>([]);
  const toggle = (local: number) =>
    setPicked((current) => (current.includes(local) ? current.filter((item) => item !== local) : [...current, local].sort((a, b) => a - b)));
  const [verseFrom, setVerseFrom] = useState<AyahPoint | null>(null);
  const [verseTo, setVerseTo] = useState<AyahPoint | null>(null);
  const [kind, setKind] = useState(defaultKind);
  const [gradeId, setGradeId] = useState(grades[0]?.id ?? "");
  const fraction = chosen === "verse" ? null : chosen;
  const hizbName = eighths.find((item) => item.hizb === viewHizb && item.thumn === 1)?.nameAr ?? "";
  const covered = fraction ? localsFromSixteenths(new Set(coveredSixteenths), viewHizb, fraction) : [];
  const portion =
    fraction && picked.length > 0
      ? portionFromParts(fraction, viewHizb, picked)
      : chosen === "verse" && verseFrom && verseTo && pointKey(verseTo) >= pointKey(verseFrom)
        ? {
            mode: "verse" as const,
            hizb: viewHizb,
            verseFrom: verseFrom.ayah,
            verseTo: verseTo.ayah,
            surahFrom: verseFrom.surah,
            surahTo: verseTo.surah,
          }
        : null;
  const strip = portion ? formatHizbPosition(portion, locale) : chosen === "verse" ? "" : t("sheet.pickPart");

  return (
    <form action={saveSessionSheet} data-testid="hizb-entry" data-cut={String(chosen)} className="grid gap-4 pb-8">
      <input type="hidden" name="intent" value={kind === "revision" ? "revisions" : "passage"} />
      <input type="hidden" name="group_id" value={groupId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="learner_id" value={learnerId} />
      <input type="hidden" name="return_hizb" value={viewHizb} />
      <input type="hidden" name="mode" value={chosen === "verse" ? "verse" : "athman"} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="grade" value={gradeId} />
      <input type="hidden" name="denom" value={fraction ?? ""} />
      <input type="hidden" name="parts" value={picked.join(",")} />
      <input type="hidden" name="hizb" value={viewHizb} />
      <div className="inline-flex w-fit gap-1 rounded-full bg-muted p-1">
        {kinds.map((item) => (
          <button
            key={item.code}
            type="button"
            aria-pressed={kind === item.code}
            onClick={() => setKind(item.code === "revision" ? "revision" : "new")}
            className={`min-h-11 rounded-full px-3 text-sm font-medium ${kind === item.code ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
          >
            {item.code === "new" ? t("sheet.kindNew") : item.code === "revision" ? t("sheet.kindRevision") : locale === "ar" ? item.labelAr : item.labelFr}
          </button>
        ))}
      </div>
      {kind === "revision" ? (
        <RevisionPanel
          learnerId={learnerId}
          cells={revisionCells}
          eighths={eighths}
          grades={grades}
          drafts={revisionDrafts}
          focusHizb={focusRevisionHizb}
        />
      ) : (
      <>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium text-primary">{t("advance.cut")}</legend>
        <div className="inline-flex w-fit max-w-full flex-wrap overflow-hidden rounded-full border border-border" data-testid="cut-choice">
          {portionsFor("new").map((item) => (
            <button
              key={String(item)}
              type="button"
              aria-pressed={chosen === item}
              onClick={() => {
                setChosen(item);
                setPicked([]);
              }}
              className={`min-h-11 px-3 text-sm font-medium ${chosen === item ? "bg-primary text-primary-foreground" : "bg-card text-primary"}`}
            >
              {t(NEW_CUT_LABEL[item])}
            </button>
          ))}
        </div>
      </fieldset>
      <HizbPicker
        hizb={viewHizb}
        cells={cells}
        onPick={(next) => {
          setViewHizb(shiftHizb(next, 0));
          setPicked([]);
          setVerseFrom(null);
          setVerseTo(null);
        }}
      />
      {fraction ? (
        <>
          <Field label={t("advance.partNumber")}>
            <Select
              aria-label={t("advance.partNumber")}
              className="text-sm"
              value=""
              onChange={(event) => {
                if (event.target.value) toggle(Number(event.target.value));
              }}
            >
              <option value="">{t("sheet.pickPart")}</option>
              {Array.from({ length: fraction }, (_, index) => index + 1).map((part) => (
                <option key={part} value={part}>
                  {picked.includes(part) ? `✓ ${part}` : part}
                </option>
              ))}
            </Select>
          </Field>
          <HizbCircle
            spot={{
              denominator: fraction,
              hizb: viewHizb,
              endHizb: viewHizb,
              localStart: picked[0] ?? 1,
              localEnd: picked.at(-1) ?? 1,
            }}
            viewHizb={viewHizb}
            title={t("sheet.hizbOf", { n: viewHizb })}
            centerLabel={t("sheet.hizbOf", { n: viewHizb })}
            arabicName={hizbName}
            initials=""
            selected={picked}
            covered={covered}
            hint={t("sheet.pickPart")}
            partLabel={(part) => t("sheet.circlePart", { n: part })}
            previousLabel={t("sheet.previousHizb")}
            nextLabel={t("sheet.nextHizb")}
            nav={false}
            onView={(next) => {
              setViewHizb(shiftHizb(next, 0));
              setPicked([]);
            }}
            onTap={toggle}
          />
        </>
      ) : (
        <VerseFields
          hizb={viewHizb}
          from={verseFrom}
          to={verseTo}
          surahs={surahs}
          eighths={eighths}
          lastVerse={lastVerse}
          onFrom={(point) => {
            setVerseFrom(point);
            setViewHizb(hizbOfPoint(point, eighths));
            setVerseTo((current) => (current && pointKey(current) >= pointKey(point) ? current : point));
          }}
          onTo={setVerseTo}
        />
      )}
      {strip ? (
        <p data-testid="portion-name" dir={locale === "ar" ? "rtl" : undefined} className="rounded-full bg-started/50 px-3 py-2 text-sm text-started-foreground">
          {locale === "ar" ? <bdi dir="rtl">{strip}</bdi> : strip}
        </p>
      ) : null}
      {fraction ? (
        <div className="flex justify-center gap-2 text-xs text-muted-foreground">
          <span>{t("sheet.legendDone")}</span>
          <span>{t("sheet.legendToday")}</span>
          <span>{t("sheet.legendNext")}</span>
        </div>
      ) : null}
      <div className="grid gap-2">
        <p className="text-sm font-medium text-primary">{t("sheet.appreciation")}</p>
        <div className="flex flex-wrap gap-2">
          {grades.map((grade) => {
            const selected = gradeId === grade.id;
            return (
              <button
                key={grade.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setGradeId(grade.id)}
                className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm ${selected ? "bg-primary text-primary-foreground" : "bg-muted text-primary"}`}
              >
                {locale === "ar" ? grade.labelAr : grade.labelFr}
              </button>
            );
          })}
        </div>
      </div>
      <Field label={t("sheet.comment")}>
        <Textarea name="comment" rows={2} />
      </Field>
      <SubmitButton label={t("advance.savePassage")} pendingLabel={t("common.saving")} />
      </>
      )}
    </form>
  );
}

type PickCell = { number: number; tone: "acquired" | "started" | "empty" | "due" };

const PICK_TONE: Record<PickCell["tone"], string> = {
  acquired: "bg-success text-success-foreground",
  started: "bg-started text-started-foreground",
  empty: "bg-border text-muted-foreground",
  due: "bg-due text-due-foreground",
};

/** 1.2.2b: ‹ Hizb N › plus a direct choice among the 60 hizbs (the grid of 1.2.1a), in both cut and verse modes. */
function HizbPicker({ hizb, cells, onPick }: { hizb: number; cells: PickCell[]; onPick: (hizb: number) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const tone = (number: number) => cells.find((cell) => cell.number === number)?.tone ?? "empty";
  return (
    <div className="grid gap-2" data-testid="hizb-picker">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={t("sheet.previousHizb")}
          disabled={hizb <= 1}
          onClick={() => onPick(hizb - 1)}
          className="inline-flex size-11 items-center justify-center rounded-full bg-muted text-lg text-primary shadow-sm disabled:opacity-40"
        >
          ‹
        </button>
        <button
          type="button"
          data-testid="hizb-picker-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-base font-semibold text-primary shadow-sm"
        >
          {t("sheet.hizbOf", { n: hizb })}
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t("sheet.nextHizb")}
          disabled={hizb >= 60}
          onClick={() => onPick(hizb + 1)}
          className="inline-flex size-11 items-center justify-center rounded-full bg-muted text-lg text-primary shadow-sm disabled:opacity-40"
        >
          ›
        </button>
      </div>
      {open ? (
        <div className="grid grid-cols-6 gap-1" data-testid="hizb-picker-grid">
          {Array.from({ length: 60 }, (_, index) => index + 1).map((number) => (
            <button
              key={number}
              type="button"
              data-testid={`pick-hizb-${number}`}
              aria-pressed={number === hizb}
              aria-label={t("sheet.hizbOf", { n: number })}
              onClick={() => {
                onPick(number);
                setOpen(false);
              }}
              className={`min-h-11 rounded-md text-sm font-semibold ${PICK_TONE[tone(number)]} ${number === hizb ? "ring-2 ring-primary ring-offset-1" : ""}`}
            >
              {number}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function pointKey(point: AyahPoint) {
  return point.surah * 1000 + point.ayah;
}

function VerseFields({
  hizb,
  from,
  to,
  surahs,
  eighths,
  lastVerse,
  onFrom,
  onTo,
}: {
  hizb: number;
  from: AyahPoint | null;
  to: AyahPoint | null;
  surahs: Surah[];
  eighths: Eighth[];
  lastVerse: { portion: VersePortion; validates: boolean } | null;
  onFrom: (point: AyahPoint) => void;
  onTo: (point: AyahPoint) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<"from" | "to" | null>(null);
  const surahName = (point: AyahPoint | null) => {
    const surah = point ? surahs.find((item) => item.number === point.surah) : undefined;
    return surah ? (locale === "ar" ? surah.nameAr : surah.nameFr) : "";
  };
  const openSheet = (which: "from" | "to") => {
    if (which === "from" && !from) onFrom(defaultStart(hizb, lastVerse, eighths, surahs));
    if (which === "to" && !to) onTo(from ?? defaultStart(hizb, lastVerse, eighths, surahs));
    setOpen(which);
  };
  const field = (which: "from" | "to", value: AyahPoint | null) => (
    <div className="grid gap-1.5 text-sm">
      <span className="font-medium">{t(which === "from" ? "advance.verseFrom" : "advance.verseTo")}</span>
      <button
        type="button"
        data-testid={which === "from" ? "verse-from" : "verse-to"}
        aria-haspopup="dialog"
        aria-expanded={open === which}
        onClick={() => openSheet(which)}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-md border bg-card px-3 text-start text-base ${open === which ? "border-primary ring-2 ring-primary/20" : "border-border"}`}
      >
        <span dir="ltr" className="text-primary">{value ? value.ayah : ""}</span>
        <span className="truncate text-xs text-muted-foreground">{surahName(value)}</span>
      </button>
    </div>
  );
  const sheetValue = open === "from" ? from : open === "to" ? to : null;
  return (
    <div className="grid gap-3">
      <input type="hidden" name="verse_from" value={from?.ayah ?? ""} />
      <input type="hidden" name="verse_to" value={to?.ayah ?? ""} />
      <input type="hidden" name="surah_from" value={from?.surah ?? ""} />
      <input type="hidden" name="surah_to" value={to?.surah ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        {field("from", from)}
        {field("to", to)}
      </div>
      {open && sheetValue ? (
        <VerseSheet
          title={t(open === "from" ? "advance.verseFrom" : "advance.verseTo")}
          value={sheetValue}
          surahs={surahs}
          surahStartAyah={(surah) => {
            const start = hizbStart(hizb, eighths);
            return surah === start.surah ? start.ayah : 1;
          }}
          onChange={open === "from" ? onFrom : onTo}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

function VerseSheet({
  title,
  value,
  surahs,
  surahStartAyah,
  onChange,
  onClose,
}: {
  title: string;
  value: AyahPoint;
  surahs: Surah[];
  surahStartAyah: (surah: number) => number;
  onChange: (point: AyahPoint) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const count = verseCount(value.surah, surahs);
  const goSurah = (number: number) => {
    if (number < 1 || number > 114) return;
    onChange({ surah: number, ayah: Math.min(Math.max(surahStartAyah(number), 1), verseCount(number, surahs)) });
  };
  const goVerse = (ayah: number) => {
    if (ayah < 1 || ayah > count) return;
    onChange({ surah: value.surah, ayah });
  };
  const surahName = (number: number) => {
    const surah = surahs.find((item) => item.number === number);
    if (!surah) return String(number);
    return locale === "ar" ? surah.nameAr : surah.nameFr;
  };
  return (
    <div className="fixed inset-0 z-50" data-testid="verse-sheet">
      <button type="button" aria-label={t("common.close")} className="absolute inset-0 bg-primary/35" onClick={onClose} />
      <div role="dialog" aria-label={title} className="absolute inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-3xl bg-card px-4 pt-3 pb-6 shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input" />
        <p className="mb-3 text-center text-base font-semibold text-primary">{title}</p>
        <div className="grid grid-cols-2 gap-3">
          <SnapColumn
            label={t("advance.surah")}
            testId="surah-wheel"
            value={String(value.surah)}
            options={surahs.map((surah) => ({
              value: String(surah.number),
              label: surahName(surah.number),
            }))}
            onPick={(next) => goSurah(Number(next))}
          />
          <SnapColumn
            label={t("advance.verse")}
            testId="verse-wheel"
            value={String(value.ayah)}
            options={Array.from({ length: count }, (_, index) => ({
              value: String(index + 1),
              label: String(index + 1),
            }))}
            onPick={(next) => goVerse(Number(next))}
          />
        </div>
      </div>
    </div>
  );
}

const SNAP = 48;

function SnapColumn({
  label,
  testId,
  value,
  options,
  onPick,
}: {
  label: string;
  testId: string;
  value: string;
  options: { value: string; label: string }[];
  onPick: (value: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fromScroll = useRef(false);
  const selected = options.some((option) => option.value === value) ? value : options[0]?.value ?? "";
  const index = Math.max(0, options.findIndex((option) => option.value === selected));
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (fromScroll.current) {
      fromScroll.current = false;
      return;
    }
    node.scrollTop = index * SNAP;
  }, [index, options]);
  return (
    <div className="grid gap-1" data-testid={testId} data-value={selected}>
      <p className="text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="relative h-[240px]">
        <div className="pointer-events-none absolute inset-x-1 top-1/2 z-0 h-12 -translate-y-1/2 rounded-xl border border-brand-accent/30 bg-accent" />
        <div
          ref={ref}
          className="relative z-10 h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
          onScroll={(event) => {
            const nextIndex = Math.min(options.length - 1, Math.max(0, Math.round(event.currentTarget.scrollTop / SNAP)));
            const next = options[nextIndex]?.value;
            if (!next || next === selected) return;
            fromScroll.current = true;
            onPick(next);
          }}
        >
          <div style={{ height: SNAP * 2 }} aria-hidden />
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              data-wheel-value={option.value}
              className={`flex h-12 w-full snap-center items-center justify-center px-1 text-center text-sm ${option.value === selected ? "font-semibold text-primary" : "text-muted-foreground"}`}
              onClick={() => onPick(option.value)}
            >
              {option.label}
            </button>
          ))}
          <div style={{ height: SNAP * 2 }} aria-hidden />
        </div>
      </div>
    </div>
  );
}
