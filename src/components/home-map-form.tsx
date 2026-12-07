"use client";

import { useState } from "react";
import { declareHomeUnits } from "@/server/actions/home-revisions";
import { useI18n } from "@/lib/i18n/provider";
import { SubmitButton } from "./submit-button";
import { HomeBadge, HomeMapLegend } from "./home-badge";

type Size = 2 | 4 | 8;

const SIZES: { size: Size; key: string }[] = [
  { size: 2, key: "home.sizeQuarter" },
  { size: 4, key: "home.sizeHalf" },
  { size: 8, key: "home.sizeWhole" },
];

/**
 * 1.5.0: home revision on the 60-hizb map (same layout as « Avancement »).
 * Pick the date and the size (1/4, 1/2 or 1 hizb), then tap the revised portions.
 * Only acquired hizbs (at the centre or before enrolment) can be tapped; the server checks it again.
 */
export function HomeMapForm({
  token,
  today,
  board,
  names,
  homeDays,
}: {
  token: string;
  today: string;
  board: { number: number; tone: string }[];
  names: string[];
  homeDays: Record<number, number>;
}) {
  const { t } = useI18n();
  const [size, setSize] = useState<Size>(8);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const allowed = new Set(board.filter((cell) => cell.tone === "acquired" || cell.tone === "due").map((cell) => cell.number));
  const parts = 8 / size;

  function toggle(start: number) {
    const next = new Set(picked);
    if (next.has(start)) next.delete(start);
    else next.add(start);
    setPicked(next);
  }

  return (
    <form action={declareHomeUnits} className="grid gap-4" data-testid="home-map-form">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="unit_size" value={size} />
      {[...picked].map((start) => (
        <input key={start} type="hidden" name="u" value={start} />
      ))}
      <div className="card-edu grid gap-3 p-4">
        <label className="grid gap-1 text-sm">
          <span>{t("home.date")}</span>
          <input
            className="min-h-11 rounded-md border border-border bg-background px-3"
            type="date"
            name="on_date"
            defaultValue={today}
            max={today}
            required
            dir="ltr"
          />
          <span className="text-xs text-muted-foreground">{t("home.dateHelp")}</span>
        </label>
        <div className="grid gap-1 text-sm">
          <span>{t("home.size")}</span>
          <div className="inline-flex w-fit rounded-full bg-muted p-1" role="radiogroup" aria-label={t("home.size")} data-testid="home-size">
            {SIZES.map((option) => (
              <button
                key={option.size}
                type="button"
                role="radio"
                aria-checked={size === option.size}
                data-testid={`home-size-${option.size}`}
                className={`min-h-10 rounded-full px-4 text-sm font-medium ${size === option.size ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
                onClick={() => {
                  setSize(option.size);
                  setPicked(new Set());
                }}
              >
                {t(option.key)}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">{t("home.sizeHelp")}</span>
        </div>
      </div>

      <div className="card-edu grid gap-3 p-4">
        <p className="text-sm text-muted-foreground">{allowed.size ? t("home.pickHint") : t("home.noAcquired")}</p>
        <div className={`grid gap-1.5 ${parts === 1 ? "grid-cols-6 sm:grid-cols-10" : parts === 2 ? "grid-cols-5 sm:grid-cols-8" : "grid-cols-4 sm:grid-cols-6"}`} data-testid="home-map">
          {board.map((cell) => {
            const open = allowed.has(cell.number);
            const name = names[cell.number - 1];
            return (
              <div key={cell.number} className={`relative grid gap-0.5 ${open ? "" : "opacity-40"}`} title={name ? `${cell.number} · ${name}` : String(cell.number)}>
                <HomeBadge days={homeDays[cell.number]} />
                <div className="flex h-9 overflow-hidden rounded border border-border" dir="ltr">
                  {Array.from({ length: parts }, (_, index) => {
                    const start = (cell.number - 1) * 8 + index * size + 1;
                    const on = picked.has(start);
                    return (
                      <button
                        key={start}
                        type="button"
                        disabled={!open}
                        aria-pressed={on}
                        aria-label={parts === 1 ? t("home.hizb", { n: String(cell.number) }) : t("home.hizbPart", { n: String(cell.number), part: `${index + 1}/${parts}` })}
                        data-testid={`home-unit-${start}`}
                        className={`flex flex-1 items-center justify-center text-xs font-semibold ${index > 0 ? "border-s border-card" : ""} ${on ? "bg-primary text-primary-foreground ring-2 ring-inset ring-primary-foreground" : open ? "" : "bg-muted text-muted-foreground"}`}
                        style={on || !open ? undefined : { background: cell.tone === "due" ? "var(--due)" : "var(--success)", color: "var(--success-foreground)" }}
                        onClick={() => toggle(start)}
                      >
                        {parts === 1 ? cell.number : ""}
                      </button>
                    );
                  })}
                </div>
                {parts > 1 ? <span className="text-center text-xs text-muted-foreground">{cell.number}</span> : null}
              </div>
            );
          })}
        </div>
        <HomeMapLegend t={t} />
        <div className="flex items-center justify-between gap-2 text-sm">
          <span data-testid="home-picked-count">{t("home.pickedCount", { n: String(picked.size) })}</span>
          {picked.size ? (
            <button type="button" className="text-primary" onClick={() => setPicked(new Set())}>
              {t("home.clear")}
            </button>
          ) : null}
        </div>
      </div>

      <label className="grid gap-1 text-sm">
        <span>{t("home.note")}</span>
        <textarea
          className="min-h-20 rounded-md border border-border bg-background px-3 py-2"
          name="note"
          maxLength={280}
          rows={3}
          placeholder={t("home.noteHint")}
        />
        <span className="text-xs text-muted-foreground">{t("home.noteHelp")}</span>
      </label>
      <p className="text-xs text-muted-foreground">{t("home.sendHelp")}</p>
      <SubmitButton label={t("home.send")} pendingLabel={t("home.sending")} disabled={picked.size === 0} />
    </form>
  );
}
