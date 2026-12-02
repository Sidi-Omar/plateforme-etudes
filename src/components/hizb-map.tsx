import Link from "next/link";
import { fractionLabel, type HizbTone } from "@/modules/quran/board";

const TONE: Record<string, { background: string; color: string }> = {
  acquired: { background: "var(--success)", color: "var(--success-foreground)" },
  started: { background: "var(--started)", color: "var(--started-foreground)" },
  empty: { background: "var(--border)", color: "var(--muted-foreground)" },
  unlearned: { background: "var(--border)", color: "var(--muted-foreground)" },
  due: { background: "var(--due)", color: "var(--due-foreground)" },
  fresh: { background: "var(--success)", color: "var(--success-foreground)" },
};

type MapCell = {
  number: number;
  tone: string;
  covered?: number;
  shownDone?: number;
  shownParts?: number;
};

function fractionOf(cell: MapCell): string | null {
  if (cell.tone !== "acquired" && cell.tone !== "started" && cell.tone !== "empty") return null;
  if (cell.covered == null || cell.shownDone == null || cell.shownParts == null) return null;
  return fractionLabel({
    number: cell.number,
    tone: cell.tone as HizbTone,
    covered: cell.covered,
    shownDone: cell.shownDone,
    shownParts: cell.shownParts,
  });
}

export function HizbMap<T extends MapCell>({
  cells,
  hrefFor,
  labelFor,
  onToggle,
  selected,
}: {
  cells: T[];
  hrefFor?: (hizb: number) => string;
  labelFor: (cell: T) => string;
  onToggle?: (hizb: number) => void;
  selected?: readonly number[];
}) {
  return (
    <div data-testid="hizb-map" className="grid grid-cols-6 gap-1 sm:grid-cols-10">
      {cells.map((cell) => {
        const tone = TONE[cell.tone] ?? TONE.empty;
        const fraction = fractionOf(cell);
        const pressed = Boolean(onToggle && selected?.includes(cell.number));
        const className = pressed
          ? "flex min-h-11 flex-col items-center justify-center rounded-md text-sm font-semibold no-underline ring-2 ring-inset ring-primary"
          : "flex min-h-11 flex-col items-center justify-center rounded-md text-sm font-semibold no-underline";
        const body = (
          <>
            <span>{cell.number}</span>
            {fraction ? <span className="text-xs font-medium leading-none">{fraction}</span> : null}
          </>
        );
        if (onToggle) {
          return (
            <button
              key={cell.number}
              type="button"
              data-testid={`hizb-cell-${cell.number}`}
              data-tone={cell.tone}
              aria-pressed={pressed}
              aria-label={labelFor(cell)}
              onClick={() => onToggle(cell.number)}
              className={className}
              style={{ background: tone.background, color: tone.color }}
            >
              {body}
            </button>
          );
        }
        return (
          <Link
            key={cell.number}
            href={hrefFor ? hrefFor(cell.number) : "#"}
            data-testid={`hizb-cell-${cell.number}`}
            data-tone={cell.tone}
            aria-label={labelFor(cell)}
            className={className}
            style={{ background: tone.background, color: tone.color }}
          >
            {body}
          </Link>
        );
      })}
    </div>
  );
}
