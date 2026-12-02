"use client";

import { useState } from "react";
import { declareHomeRevision } from "@/server/actions/home-revisions";
import { useI18n } from "@/lib/i18n/provider";
import { SubmitButton } from "./submit-button";
import { Select } from "@/components/ui/select";

export function HomeDeclareForm({
  token,
  today,
  names,
}: {
  token: string;
  today: string;
  names: string[];
}) {
  const { t } = useI18n();
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [marks, setMarks] = useState<Record<number, "known" | "review">>({});
  const valid = from >= 1 && to <= 60 && from <= to;
  const span = valid ? Array.from({ length: to - from + 1 }, (_, index) => from + index) : [];

  function optionLabel(index: number) {
    const n = index + 1;
    const name = names[index];
    return name ? t("home.hizbNamed", { n: String(n), name }) : t("home.hizb", { n: String(n) });
  }

  return (
    <form action={declareHomeRevision} className="grid gap-4" data-home="form" data-testid="home-declare-form">
      <input type="hidden" name="token" value={token} />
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
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">
          <span>{t("home.from")}</span>
          <Select
            inline
            name="hizb_from"
            value={from}
            onChange={(event) => {
              const next = Number(event.target.value);
              setFrom(next);
              if (to < next) setTo(next);
            }}
          >
            {names.map((_, index) => (
              <option key={index + 1} value={index + 1}>
                {optionLabel(index)}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-sm">
          <span>{t("home.to")}</span>
          <Select
            inline
            name="hizb_to"
            value={to}
            onChange={(event) => setTo(Number(event.target.value))}
          >
            {names.map((_, index) => (
              <option key={index + 1} value={index + 1}>
                {optionLabel(index)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {!valid ? <p className="text-sm text-muted-foreground">{t("home.badRange")}</p> : null}
      <ul className="grid gap-3">
        {span.map((hizb) => {
          const choice = marks[hizb] ?? "known";
          return (
            <li key={hizb} className="card-edu p-3">
              <p className="text-sm font-medium">
                <span dir="ltr">{hizb}</span>
                {names[hizb - 1] ? (
                  <span className="ms-2" dir="rtl">
                    {names[hizb - 1]}
                  </span>
                ) : null}
              </p>
              <input type="hidden" name={`mark_${hizb}`} value={choice} />
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["known", "review"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`min-h-11 rounded-md border px-2 text-sm ${choice === value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                    onClick={() => setMarks({ ...marks, [hizb]: value })}
                  >
                    {t(value === "known" ? "home.known" : "home.review")}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <label className="grid gap-1 text-sm">
        <span>{t("home.note")}</span>
        <textarea
          className="min-h-20 rounded-md border border-border bg-background px-3 py-2"
          name="note"
          maxLength={280}
          rows={3}
          placeholder={t("home.noteHint")}
        />
      </label>
      <SubmitButton label={t("home.send")} pendingLabel={t("home.sending")} disabled={!valid} />
    </form>
  );
}
