"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { portionFromParts } from "@/modules/quran/evaluation";
import { formatRecitationPart } from "@/modules/quran/format";
import type { Eighth } from "@/modules/quran/progress";
import { portionsFor, type RevisionDraft, type RevisionPortion, type RevisionTone } from "@/modules/quran/revision";
import { HizbMap } from "./hizb-map";
import { SubmitButton } from "./submit-button";
import { Field } from "./ui-bits";
import { Textarea } from "./ui/textarea";

type Grade = { id: string; labelFr: string; labelAr: string; validates: boolean };

const CUT_LABEL: Record<RevisionPortion, "advance.quarter" | "advance.half" | "advance.hizb"> = {
  4: "advance.quarter",
  2: "advance.half",
  1: "advance.hizb",
};

const SWATCH: Record<RevisionTone, string> = {
  unlearned: "var(--border)",
  due: "var(--due)",
  fresh: "var(--success)",
};

function keyOf(hizb: number, part: number) {
  return `${hizb}:${part}`;
}

export function RevisionPanel({
  learnerId,
  cells,
  eighths,
  grades,
  drafts,
  focusHizb,
}: {
  learnerId: string;
  cells: { number: number; tone: RevisionTone; revised?: number }[];
  eighths: Eighth[];
  grades: Grade[];
  drafts: RevisionDraft[];
  focusHizb: number | null;
}) {
  const { t, locale } = useI18n();
  const saved = drafts.filter((draft) => draft.denominator === (drafts[0]?.denominator ?? 4));
  const [cut, setCut] = useState<RevisionPortion>(saved[0]?.denominator ?? 4);
  const [picked, setPicked] = useState<string[]>(() => {
    if (saved.length > 0) return saved.map((draft) => keyOf(draft.hizb, draft.part));
    if (focusHizb != null && focusHizb >= 1 && focusHizb <= 60) return [keyOf(focusHizb, 1)];
    return [];
  });
  const [gradeOf, setGradeOf] = useState<Record<string, string>>(() =>
    Object.fromEntries(saved.map((draft) => [keyOf(draft.hizb, draft.part), draft.gradeId])),
  );
  const [noteOf, setNoteOf] = useState<Record<string, string>>(() =>
    Object.fromEntries(saved.map((draft) => [keyOf(draft.hizb, draft.part), draft.comment])),
  );
  const selectedHizbs = [...new Set(picked.map((key) => Number(key.split(":")[0])))]
    .filter((hizb) => hizb >= 1 && hizb <= 60)
    .sort((a, b) => a - b);
  const partsOf = (hizb: number) =>
    picked
      .filter((key) => key.startsWith(`${hizb}:`))
      .map((key) => Number(key.split(":")[1]))
      .filter((part) => part >= 1 && part <= cut)
      .sort((a, b) => a - b);
  const rowCount = selectedHizbs.reduce((sum, hizb) => sum + partsOf(hizb).length, 0);

  const toggleHizb = (hizb: number) => {
    const has = picked.some((key) => key.startsWith(`${hizb}:`));
    setPicked(has ? picked.filter((key) => !key.startsWith(`${hizb}:`)) : [...picked, keyOf(hizb, 1)]);
  };
  const togglePart = (hizb: number, part: number) => {
    const key = keyOf(hizb, part);
    setPicked(picked.includes(key) ? picked.filter((item) => item !== key) : [...picked, key]);
  };
  const changeCut = (next: RevisionPortion) => {
    if (next === cut) return;
    setCut(next);
    setPicked(selectedHizbs.map((hizb) => keyOf(hizb, 1)));
  };

  return (
    <div data-testid="revision-panel" className="grid min-w-0 gap-3">
      <input type="hidden" name="rev_denom" value={cut} />
      {saved.map((draft) => (
        <input key={draft.loaded} type="hidden" name={`rev_loaded_${learnerId}`} value={draft.loaded} />
      ))}
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium text-primary">{t("advance.cut")}</legend>
        <div className="inline-flex w-fit max-w-full flex-wrap overflow-hidden rounded-full border border-border" data-testid="revision-cut">
          {portionsFor("revision").map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={cut === item}
              onClick={() => changeCut(item)}
              className={`min-h-11 px-3 text-sm font-medium ${cut === item ? "bg-primary text-primary-foreground" : "bg-card text-primary"}`}
            >
              {t(CUT_LABEL[item])}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-muted-foreground">{t("sheet.revisionPick")}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" data-testid="revision-legend">
        {(["unlearned", "due", "fresh"] as const).map((tone) => (
          <span key={tone} className="inline-flex items-center gap-1">
            <i className="size-3 rounded-sm" style={{ background: SWATCH[tone] }} />
            {t(tone === "fresh" ? "sheet.revisionFresh" : tone === "due" ? "sheet.revisionDue" : "sheet.revisionUnlearned")}
          </span>
        ))}
      </div>
      <HizbMap
        cells={cells}
        selected={selectedHizbs}
        onToggle={toggleHizb}
        labelFor={(cell) => {
          const name =
            cell.tone === "fresh" ? t("sheet.revisionFresh") : cell.tone === "due" ? t("sheet.revisionDue") : t("sheet.revisionUnlearned");
          return `${t("sheet.hizbOf", { n: cell.number })} · ${name}`;
        }}
      />
      {selectedHizbs.map((hizb) => {
        const parts = partsOf(hizb);
        const name = eighths.find((item) => item.hizb === hizb && item.thumn === 1)?.nameAr ?? "";
        return (
          <div key={hizb} data-testid={`revision-hizb-${hizb}`} className="grid min-w-0 gap-3 rounded-md border border-border p-3">
            <p className="text-sm font-medium text-primary">
              {t("sheet.hizbOf", { n: hizb })}
              {name ? <span className="ms-2 font-normal">{name}</span> : null}
            </p>
            {cut > 1 ? (
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: cut }, (_, index) => index + 1).map((part) => {
                  const on = parts.includes(part);
                  return (
                    <button
                      key={part}
                      type="button"
                      aria-pressed={on}
                      onClick={() => togglePart(hizb, part)}
                      className={`min-h-11 min-w-11 rounded-md border px-3 text-sm ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-primary"}`}
                    >
                      {part}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {parts.map((part) => {
              const key = keyOf(hizb, part);
              const portion = portionFromParts(cut, hizb, [part]);
              const title = portion ? formatRecitationPart(portion, locale) : t("sheet.hizbOf", { n: hizb });
              const gradeId = gradeOf[key] || grades[0]?.id || "";
              return (
                <div key={key} data-testid={`revision-portion-${hizb}-${part}`} className="grid min-w-0 gap-2">
                  <input type="hidden" name={`rev_portion_${learnerId}`} value={key} />
                  {cut > 1 ? (
                    <p className="text-sm text-primary" dir={locale === "ar" ? "rtl" : undefined}>
                      {locale === "ar" ? <bdi dir="rtl">{title}</bdi> : title}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {grades.map((grade) => (
                      <button
                        key={grade.id}
                        type="button"
                        aria-pressed={gradeId === grade.id}
                        onClick={() => setGradeOf({ ...gradeOf, [key]: grade.id })}
                        className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm ${gradeId === grade.id ? "bg-primary text-primary-foreground" : "bg-muted text-primary"}`}
                      >
                        {locale === "ar" ? grade.labelAr : grade.labelFr}
                      </button>
                    ))}
                  </div>
                  <input type="hidden" name={`grade_${learnerId}_${hizb}_${part}`} value={gradeId} />
                  <Field label={t("sheet.comment")}>
                    <Textarea
                      name={`comment_${learnerId}_${hizb}_${part}`}
                      rows={2}
                      value={noteOf[key] ?? ""}
                      onChange={(event) => setNoteOf({ ...noteOf, [key]: event.target.value })}
                    />
                  </Field>
                </div>
              );
            })}
          </div>
        );
      })}
      {rowCount > 0 ? <SubmitButton label={t("advance.saveRevision")} pendingLabel={t("common.saving")} /> : null}
    </div>
  );
}
