"use client";

import { useId } from "react";
import { sliceTone, type CircleSpot, type SliceTone } from "@/modules/quran/circle";
import { Select } from "@/components/ui/select";

const INK: Record<SliceTone, string> = {
  done: "var(--success-foreground)",
  today: "var(--success-foreground)",
  open: "var(--muted-foreground)",
};

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function segment(index: number, total: number, cx: number, cy: number, radius: number) {
  const sweep = (2 * Math.PI) / total;
  const gap = total === 16 ? 0.3 : 0.42;
  const start = -Math.PI / 2 + index * sweep + gap / 2;
  const end = -Math.PI / 2 + (index + 1) * sweep - gap / 2;
  const point = (angle: number) => [round(cx + radius * Math.cos(angle)), round(cy + radius * Math.sin(angle))];
  const [x0, y0] = point(start);
  const [x1, y1] = point(end);
  return {
    d: `M ${x0} ${y0} A ${radius} ${radius} 0 0 1 ${x1} ${y1}`,
    mid: (start + end) / 2,
  };
}

export function HizbCircle({
  spot,
  viewHizb,
  selected,
  covered = [],
  title,
  centerLabel,
  arabicName,
  initials,
  hint,
  partLabel,
  previousLabel,
  nextLabel,
  onView,
  onTap,
  nav = true,
}: {
  spot: CircleSpot;
  viewHizb: number;
  selected?: number[];
  covered?: number[];
  title: string;
  centerLabel: string;
  arabicName: string;
  initials: string;
  hint: string;
  partLabel: (part: number) => string;
  previousLabel: string;
  nextLabel: string;
  onView: (hizb: number) => void;
  onTap: (local: number) => void;
  /** 1.2.2b: false when the screen shows its own hizb picker above the circle. */
  nav?: boolean;
}) {
  const total = spot.denominator;
  const gradId = `today-${useId().replace(/:/g, "")}`;
  const size = 292;
  const center = size / 2;
  const radius = 112;
  const stroke = total === 16 ? 26 : total === 4 ? 42 : 34;
  return (
    <div data-testid="hizb-circle" className="grid gap-3">
      {nav ? (
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={previousLabel}
          disabled={viewHizb <= 1}
          onClick={() => onView(viewHizb - 1)}
          className="inline-flex size-9 items-center justify-center rounded-full bg-muted text-lg text-primary shadow-sm disabled:opacity-40"
        >
          ‹
        </button>
        <label className="grid justify-items-center gap-1 text-xs text-muted-foreground">
          <span>{hint}</span>
          <Select
            aria-label={centerLabel}
            inline className="min-h-9 rounded-full px-3 text-sm font-semibold text-primary"
            value={viewHizb}
            onChange={(event) => onView(Number(event.target.value))}
          >
            {Array.from({ length: 60 }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </Select>
        </label>
        <button
          type="button"
          aria-label={nextLabel}
          disabled={viewHizb >= 60}
          onClick={() => onView(viewHizb + 1)}
          className="inline-flex size-9 items-center justify-center rounded-full bg-muted text-lg text-primary shadow-sm disabled:opacity-40"
        >
          ›
        </button>
      </div>
      ) : null}
      <div className="relative mx-auto w-full max-w-[320px]">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full touch-manipulation" role="group" aria-label={title}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--brand-accent)" />
              <stop offset="1" stopColor="var(--success)" />
            </linearGradient>
          </defs>
          {Array.from({ length: total }, (_, index) => {
            const local = index + 1;
            const tone = selected
              ? selected.includes(local)
                ? "today"
                : covered.includes(local)
                  ? "done"
                  : "open"
              : sliceTone(spot, viewHizb, local);
            const arc = segment(index, total, center, center, radius);
            const [x, y] = [round(center + radius * Math.cos(arc.mid)), round(center + radius * Math.sin(arc.mid))];
            const strokePaint = tone === "today" ? `url(#${gradId})` : tone === "done" ? "var(--excellent)" : "var(--border)";
            return (
              <g key={local}>
                <path
                  d={arc.d}
                  fill="none"
                  stroke={strokePaint}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  role="button"
                  tabIndex={0}
                  aria-label={partLabel(local)}
                  aria-pressed={tone === "today"}
                  data-testid={`slice-${local}`}
                  data-tone={tone}
                  className="cursor-pointer"
                  style={tone === "today" ? { filter: "drop-shadow(0 2px 2px color-mix(in srgb, var(--success) 35%, transparent))" } : undefined}
                  onClick={() => onTap(local)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onTap(local);
                    }
                  }}
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={INK[tone]}
                  fontSize={total === 16 ? 12 : total === 4 ? 16 : 13}
                  fontWeight={600}
                  pointerEvents="none"
                >
                  {local}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          {initials ? (
            <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials}
            </span>
          ) : null}
          <span className={`${initials ? "mt-1" : ""} text-base font-semibold text-primary`}>{centerLabel}</span>
          {arabicName ? <span className="text-xs text-muted-foreground">{arabicName}</span> : null}
        </div>
      </div>
    </div>
  );
}
