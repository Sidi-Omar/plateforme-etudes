import Link from "next/link";
import { fractionLabel, type HizbTone } from "@/modules/quran/board";

const TONE: Record<string, { background: string; color: string }> = {
  acquired: { background: "#1F8F7E", color: "#FFFFFF" },
  started: { background: "#F3E6C4", color: "#6B5420" },
  empty: { background: "#E7EDF3", color: "#5C6B80" },
  unlearned: { background: "#E7EDF3", color: "#5C6B80" },
  due: { background: "#C2410C", color: "#FFFFFF" },
  fresh: { background: "#1F8F7E", color: "#FFFFFF" },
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
          ? "flex min-h-11 flex-col items-center justify-center rounded-md text-sm font-semibold no-underline ring-2 ring-inset ring-[#1F3A5F]"
          : "flex min-h-11 flex-col items-center justify-center rounded-md text-sm font-semibold no-underline";
        const body = (
          <>
            <span>{cell.number}</span>
            {fraction ? <span className="text-[10px] font-medium leading-none">{fraction}</span> : null}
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
