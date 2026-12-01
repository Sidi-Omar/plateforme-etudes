import { saveSessionSheet } from "@/server/actions";
import type { Pace } from "@/modules/quran/evaluation";

const CUTS: Pace[] = [16, 8, 4];

export function DivisionSwitch({
  groupId,
  date,
  learnerId,
  pace,
  hizb,
  label,
  nameFor,
}: {
  groupId: string;
  date: string;
  learnerId: string;
  pace: Pace;
  hizb?: number;
  label: string;
  nameFor: (pace: Pace) => string;
}) {
  return (
    <form action={saveSessionSheet} className="flex flex-wrap items-center gap-2" data-testid="division-switch">
      <input type="hidden" name="intent" value="pace" />
      <input type="hidden" name="group_id" value={groupId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="learner_id" value={learnerId} />
      {hizb ? <input type="hidden" name="return_hizb" value={hizb} /> : null}
      <p className="text-sm font-medium text-[#1F3A5F]">{label}</p>
      <div className="inline-flex w-fit overflow-hidden rounded-full border border-border">
        {CUTS.map((value) => (
          <button
            key={value}
            type="submit"
            name="pace_denominator"
            value={value}
            aria-pressed={pace === value}
            className={`min-h-9 px-3 text-sm font-medium ${pace === value ? "bg-[#1F8F7E] text-white" : "bg-white text-[#1F3A5F]"}`}
          >
            {nameFor(value)}
          </button>
        ))}
      </div>
    </form>
  );
}
