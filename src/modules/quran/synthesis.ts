import { isCountedPresent, sessionIsHeld } from "@/lib/core/presence";
import type { Locale } from "@/lib/i18n/types";
import type { AttendanceStatus } from "@/lib/types";
import type { AthmanPortion, Portion } from "./evaluation";
import { formatRecitationPart } from "./format";
import { shortHizbNameAr } from "./hizb-names";

/** 1.2.3: presence of a learner in one session. An explicit mark wins, so a teacher can correct it both ways. */
export type SessionPresence = "present" | "absent" | "pending";

export function sessionPresence(input: { attendance: AttendanceStatus | null; todayCount: number }): SessionPresence {
  if (input.attendance === "present" || input.attendance === "late") return "present";
  if (input.attendance === "absent" || input.attendance === "excused") return "absent";
  return input.todayCount > 0 ? "present" : "pending";
}

export type NoteTone = "top" | "good" | "fair" | "redo";

type Grade = { id: string; labelFr: string; labelAr: string; value: number; validates: boolean };
type Passage = { kind: string; gradeId: string; portion: Portion };
type Learner = {
  id: string;
  fullName: string;
  fullNameAr: string;
  attendance: AttendanceStatus | null;
  todayCount: number;
  pendingJoin: string | null;
  todayPassages: Passage[];
};

export type SynthesisItem = { text: string; note: string; tone: NoteTone };
export type SynthesisRow = { id: string; fullName: string; fullNameAr: string; items: SynthesisItem[] };
export type SessionSynthesis = {
  total: number;
  memorized: SynthesisRow[];
  revised: SynthesisRow[];
  present: SynthesisRow[];
  absent: SynthesisRow[];
};

/** Whole hizbs covered by a portion (1.2.3 revision lines « Hizb 3 → 5 »), or null when it is a part of a hizb. */
export function wholeHizbs(portion: Portion): [number, number] | null {
  if (portion.mode !== "athman") return null;
  const d = portion.denominator;
  if (portion.parts && portion.parts.length > 0 && portion.parts.length !== portion.end - portion.start + 1) return null;
  if ((portion.start - 1) % d !== 0 || portion.end % d !== 0 || portion.end < portion.start) return null;
  return [(portion.start - 1) / d + 1, portion.end / d];
}

function hizbWithName(hizb: number, locale: Locale): string {
  const name = shortHizbNameAr(hizb);
  if (locale === "ar") return name ? `الحزب ${hizb} (${name})` : `الحزب ${hizb}`;
  return name ? `Hizb ${hizb} (${name})` : `Hizb ${hizb}`;
}

export function hizbRangeLabel(from: number, to: number, locale: Locale): string {
  return from === to ? hizbWithName(from, locale) : `${hizbWithName(from, locale)} → ${hizbWithName(to, locale)}`;
}

function toneOf(grade: Grade | undefined, grades: Grade[]): NoteTone {
  if (!grade || !grade.validates) return "redo";
  const passing = grades.filter((item) => item.validates).map((item) => item.value);
  if (grade.value >= Math.max(...passing)) return "top";
  if (passing.length > 2 && grade.value <= Math.min(...passing)) return "fair";
  return "good";
}

function itemsOf(passages: Passage[], grades: Grade[], locale: Locale, wholeAsRange: boolean): SynthesisItem[] {
  const items: (SynthesisItem & { range?: [number, number]; gradeId: string })[] = [];
  for (const passage of passages) {
    const grade = grades.find((item) => item.id === passage.gradeId);
    const note = grade ? (locale === "ar" ? grade.labelAr : grade.labelFr) : "";
    const tone = toneOf(grade, grades);
    const range = wholeAsRange ? wholeHizbs(passage.portion) : null;
    const last = items.at(-1);
    if (range && last?.range && last.gradeId === passage.gradeId && last.range[1] + 1 === range[0]) {
      last.range = [last.range[0], range[1]];
      last.text = hizbRangeLabel(last.range[0], last.range[1], locale);
      continue;
    }
    items.push({
      text: range ? hizbRangeLabel(range[0], range[1], locale) : formatRecitationPart(passage.portion, locale),
      note,
      tone,
      gradeId: passage.gradeId,
      ...(range ? { range } : {}),
    });
  }
  return items.map(({ text, note, tone }) => ({ text, note, tone }));
}

export function sessionSynthesis(
  learners: Learner[],
  grades: Grade[],
  locale: Locale,
  options?: { cancelled?: boolean },
): SessionSynthesis {
  const members = learners.filter((learner) => !learner.pendingJoin);
  const held = sessionIsHeld({ cancelled: options?.cancelled, members });
  const row = (learner: Learner, items: SynthesisItem[] = []): SynthesisRow => ({
    id: learner.id,
    fullName: learner.fullName,
    fullNameAr: learner.fullNameAr,
    items,
  });
  const ofKind = (learner: Learner, kind: string) => learner.todayPassages.filter((passage) => passage.kind === kind);
  return {
    total: members.length,
    memorized: members
      .filter((learner) => ofKind(learner, "new").length > 0)
      .map((learner) => row(learner, itemsOf(ofKind(learner, "new"), grades, locale, false))),
    revised: members
      .filter((learner) => ofKind(learner, "revision").length > 0)
      .map((learner) => {
        const sorted = [...ofKind(learner, "revision")].sort((a, b) => startOf(a.portion) - startOf(b.portion));
        return row(learner, itemsOf(sorted, grades, locale, true));
      }),
    // Held session: unmarked members are present (same rule as presenceLines). Excused stay out of both lists.
    present: members.filter((learner) => held && isCountedPresent(learner.attendance)).map((learner) => row(learner)),
    absent: members.filter((learner) => held && learner.attendance === "absent").map((learner) => row(learner)),
  };
}

function startOf(portion: Portion): number {
  if (portion.mode === "athman") return ((portion as AthmanPortion).start - 1) / portion.denominator;
  if (portion.mode === "verse") return portion.hizb - 1;
  return 0;
}
