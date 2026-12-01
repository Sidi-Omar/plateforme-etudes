"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { displayName } from "@/lib/names";
import type { NoteTone, SessionSynthesis, SynthesisRow } from "@/modules/quran/synthesis";

const NOTE: Record<NoteTone, string> = {
  top: "bg-[#E8F6EC] text-[#1F8F4E]",
  good: "bg-[#E4F5F1] text-[#1F8F7E]",
  fair: "bg-[#FDF1E2] text-[#D9822B]",
  redo: "bg-[#FDECEC] text-[#C4473A]",
};

type Kind = "memorized" | "revised" | "present" | "absent";

const LOOK: Record<Kind, { tint: string; ink: string; icon: React.ReactNode }> = {
  memorized: {
    tint: "#E8F6EC",
    ink: "#1F8F4E",
    icon: <path d="M4 5c3-1.5 5.5-1.5 8 0v15c-2.5-1.5-5-1.5-8 0zM20 5c-3-1.5-5.5-1.5-8 0v15c2.5-1.5 5-1.5 8 0z" />,
  },
  revised: { tint: "#E8F0FD", ink: "#1F4FA0", icon: <path d="M4 19V5h11l5 5v9zM15 5v5h5M8 13h6M8 17h6" /> },
  present: {
    tint: "#E4F5F1",
    ink: "#1F8F7E",
    icon: (
      <>
        <circle cx="9" cy="8" r="3" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6M15 20c0-2.5 1.5-4.5 3.5-4.5S22 17.5 22 20" />
      </>
    ),
  },
  absent: {
    tint: "#FDECEC",
    ink: "#C4473A",
    icon: (
      <>
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5 20c0-3.4 3.1-6 7-6s7 2.6 7 6M16 7l5 5M21 7l-5 5" />
      </>
    ),
  },
};

function Icon({ kind, size }: { kind: Kind; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={LOOK[kind].ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {LOOK[kind].icon}
    </svg>
  );
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/** 1.2.3: synthesis of one session: counters, then four lists that fold with a tiny triangle. */
export function SessionSynthesisView({ synthesis }: { synthesis: SessionSynthesis }) {
  const { t } = useI18n();
  const counters: { kind: Kind; value: string; label: string }[] = [
    { kind: "present", value: `${synthesis.present.length}/${synthesis.total}`, label: t("synth.present") },
    { kind: "memorized", value: String(synthesis.memorized.length), label: t("synth.memorized") },
    { kind: "revised", value: String(synthesis.revised.length), label: t("synth.revised") },
    { kind: "absent", value: String(synthesis.absent.length), label: t("synth.absent") },
  ];
  return (
    <div className="grid gap-3" data-testid="session-synthesis">
      <div className="grid grid-cols-2 gap-2.5" data-testid="synth-counters">
        {counters.map((item) => (
          <div key={item.kind} className="flex min-w-0 items-center gap-2.5 rounded-2xl p-2.5 shadow-[0_3px_10px_#16356B10]" style={{ background: LOOK[item.kind].tint }}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-white">
              <Icon kind={item.kind} size={20} />
            </span>
            <span className="min-w-0">
              <span className="block text-lg leading-tight font-bold" style={{ color: LOOK[item.kind].ink }} data-testid={`synth-count-${item.kind}`}>
                {item.value}
              </span>
              <span className="block text-xs leading-tight text-muted-foreground">{item.label}</span>
            </span>
          </div>
        ))}
      </div>
      <Section kind="memorized" rows={synthesis.memorized} />
      <Section kind="revised" rows={synthesis.revised} />
      <Section kind="present" rows={synthesis.present} />
      <Section kind="absent" rows={synthesis.absent} />
    </div>
  );
}

function Section({ kind, rows }: { kind: Kind; rows: SynthesisRow[] }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(true);
  const rtl = locale === "ar";
  // Folded: points toward the other side (right in French, left in Arabic). Unfolded: points down.
  const rotation = open ? "rotate-90" : rtl ? "rotate-180" : "";
  return (
    <section className="overflow-hidden rounded-2xl bg-card shadow-[0_3px_10px_#16356B10]" data-testid={`synth-${kind}`} data-open={open ? "1" : "0"}>
      <div role="heading" aria-level={2} className="flex items-center gap-2 px-3 py-2.5 text-[15px] font-bold">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={t(open ? "synth.fold" : "synth.unfold")}
          data-testid={`synth-toggle-${kind}`}
          className="-m-1.5 inline-flex shrink-0 items-center justify-center bg-transparent p-1.5 text-muted-foreground"
        >
          <svg viewBox="0 0 10 10" width={9} height={9} className={`transition-transform ${rotation}`} aria-hidden>
            <path d="M2 1 L8 5 L2 9 Z" fill="currentColor" />
          </svg>
        </button>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg" style={{ background: LOOK[kind].tint }}>
          <Icon kind={kind} size={16} />
        </span>
        <span className="min-w-0 flex-1">{t(`synth.${kind}`)}</span>
        <span className="text-[13px] font-bold" style={{ color: LOOK[kind].ink }}>
          {rows.length}
        </span>
      </div>
      {open ? (
        rows.length === 0 ? (
          <p className="border-t border-border px-3 py-2 text-sm text-muted-foreground">{t("synth.empty")}</p>
        ) : (
          <ul>
            {rows.map((row) => {
              const name = displayName(row, locale);
              const other = locale === "ar" ? row.fullName : row.fullNameAr;
              return (
                <li key={row.id} className="flex min-w-0 items-center gap-2.5 border-t border-border px-3 py-2" data-testid="synth-row">
                  <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold" style={{ background: LOOK[kind].tint, color: LOOK[kind].ink }}>
                    {initialsOf(row.fullName || row.fullNameAr)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] leading-tight font-semibold">{name}</span>
                    {other && other !== name ? (
                      <bdi className="block truncate text-[12.5px] leading-tight text-muted-foreground" dir={locale === "ar" ? "ltr" : "rtl"}>
                        {other}
                      </bdi>
                    ) : null}
                  </span>
                  {row.items.length > 0 ? (
                    <span className="grid max-w-[55%] shrink-0 justify-items-end gap-1 text-end">
                      {row.items.map((item, index) => (
                        <span key={index} className="grid justify-items-end">
                          <span className="text-xs font-semibold text-[#1F4FA0]">{item.text}</span>
                          {item.note ? <span className={`mt-0.5 rounded-full px-[7px] py-px text-[10.5px] font-bold ${NOTE[item.tone]}`}>{item.note}</span> : null}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </section>
  );
}
