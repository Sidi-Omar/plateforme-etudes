import type { GradeStep } from "@/lib/core/stats";

/** Pure SVG line chart. Colours follow the active palette tokens. */
export function AppreciationChart({
  points,
  scale,
  locale,
  label,
}: {
  points: { date: string; value: number; tick: string }[];
  scale: GradeStep[];
  locale: "ar" | "fr";
  label: string;
}) {
  const steps = [...scale].sort((a, b) => a.value - b.value);
  const min = steps[0]?.value ?? 1;
  const max = steps[steps.length - 1]?.value ?? 4;
  const width = 320;
  const height = 180;
  const padL = 72;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const yOf = (value: number) => padT + innerH * (1 - (value - min) / (max - min || 1));
  const xOf = (index: number) => padL + (points.length <= 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${xOf(index).toFixed(1)} ${yOf(point.value).toFixed(1)}`)
    .join(" ");
  const tickIndexes = tickIndexesOf(points.length);
  return (
    <svg style={{ direction: "ltr" }} viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={label} className="max-w-full">
      {steps.map((step) => (
        <g key={step.value}>
          <line x1={padL} x2={width - padR} y1={yOf(step.value)} y2={yOf(step.value)} stroke="var(--border)" strokeWidth="1" />
          <text x={padL - 6} y={yOf(step.value) + 3} textAnchor="end" fontSize="12" fill="var(--muted-foreground)">
            {locale === "ar" ? step.labelAr : step.labelFr}
          </text>
        </g>
      ))}
      {path ? <path d={path} fill="none" stroke="var(--primary)" strokeWidth="2" /> : null}
      {points.map((point, index) => (
        <circle key={`${point.date}-${index}`} cx={xOf(index)} cy={yOf(point.value)} r="3" fill="var(--primary)" />
      ))}
      {tickIndexes.map((index) => (
        <text key={points[index].date + index} x={xOf(index)} y={height - 8} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)">
          {points[index].tick}
        </text>
      ))}
    </svg>
  );
}

function tickIndexesOf(count: number): number[] {
  if (count <= 6) return Array.from({ length: count }, (_, index) => index);
  const inner = [0, Math.round((count - 1) / 3), Math.round(((count - 1) * 2) / 3), count - 1];
  return [...new Set(inner)];
}

/** Pure SVG presence bars for the last 7 days. 1.4.3: capped at 200 px high on wide screens (no tall, stretched chart on PC). */
export function PresenceBars({
  bars,
  label,
  captions,
}: {
  bars: { date: string; present: number; expected: number; state: string; tick: string }[];
  label: string;
  captions?: { present: string; absent: string; rest: string };
}) {
  const width = 360;
  const height = 200;
  const padL = 8;
  const padR = 8;
  const padT = 22;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = Math.max(1, ...bars.map((bar) => Math.max(bar.expected, bar.present)));
  const gap = 6;
  const barW = Math.max(12, (innerW - gap * (bars.length - 1)) / (bars.length || 1));
  return (
    <div className="w-full min-w-0">
    <svg style={{ direction: "ltr" }} viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={label} className="h-auto w-full max-w-full lg:max-h-[200px]" preserveAspectRatio="xMidYMid meet">
      {bars.map((bar, index) => {
        const x = padL + index * (barW + gap);
        const h = bar.state === "rest" ? 0 : (bar.present / max) * innerH;
        const y = padT + innerH - h;
        const display = bar.state === "rest" ? "—" : bar.expected > 1 || bar.present > 1 ? `${bar.present}/${bar.expected}` : String(bar.present);
        return (
          <g key={bar.date}>
            <line x1={x} x2={x + barW} y1={padT + innerH} y2={padT + innerH} stroke="var(--border)" strokeWidth="1" />
            {h > 0 ? <rect x={x} y={y} width={barW} height={Math.max(h, 2)} rx="3" fill="var(--primary)" /> : null}
            {bar.state === "absent" && bar.expected > 0 ? (
              <rect x={x} y={padT + innerH - Math.max((bar.expected / max) * innerH, 2)} width={barW} height={Math.max((bar.expected / max) * innerH, 2)} rx="3" fill="var(--primary)" opacity="0.2" />
            ) : null}
            <text x={x + barW / 2} y={Math.max(12, y - 5)} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)">
              {display}
            </text>
            <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="12" fill="var(--muted-foreground)">
              {bar.tick}
            </text>
          </g>
        );
      })}
    </svg>
    {captions ? (
      <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{captions.present}</span>
        <span>{captions.absent}</span>
        <span>{captions.rest}</span>
      </p>
    ) : null}
    </div>
  );
}
