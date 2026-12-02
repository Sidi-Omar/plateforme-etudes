import "server-only";

import type { PresenceFact } from "@/lib/core/presence";
import type { GradeStep } from "@/lib/core/stats";
import { zonedToday } from "@/lib/core/dates";
import { withOwner } from "@/lib/db/client";
import { asDate, asNumber, asText } from "@/lib/db/map";
import { hizbBoard } from "@/modules/quran/board";
import { parsePace, type Portion } from "@/modules/quran/evaluation";
import { applyRevisionAlert, lastActivityByHizb, parseAcquiredDirection, parseAcquiredHizbs, priorCovering } from "@/modules/quran/prior";
import { mushafOf } from "./context";
import { portionOf } from "./sessions";

export type HomeRecitation = {
  id: string;
  on: string;
  kind: string;
  labelFr: string;
  labelAr: string;
  validates: boolean;
  gradeValue: number | null;
  portion: Portion;
};

export type HomeProgress =
  | {
      status: "ok";
      today: string;
      board: ReturnType<typeof applyRevisionAlert>;
      recitations: HomeRecitation[];
      presence: PresenceFact[];
      grades: GradeStep[];
    }
  | { status: "none"; reason: string };

/**
 * 1.5.0: progress shown on the personal link (/r/…), without an account.
 * Everything personal comes from public.home_progress_for_token (token + consent checked in SQL);
 * the owner connection only adds the centre's mushaf reference tables, which hold no personal data.
 */
export async function homeProgress(token: string): Promise<HomeProgress> {
  return withOwner(async (db) => {
    const rows = await db.query<{ data: Record<string, unknown> | string }>(`select public.home_progress_for_token($1) as data`, [token]);
    const raw = rows[0]?.data;
    const data = (typeof raw === "string" ? JSON.parse(raw) : raw ?? {}) as Record<string, unknown>;
    const status = String(data.status ?? "invalid");
    if (status !== "ok") return { status: "none", reason: status };

    const today = asDate(data.today) ?? zonedToday().iso;
    const recitations = ((data.recitations as Record<string, unknown>[] | undefined) ?? [])
      .filter((row) => row.cancelled_at == null)
      .map((row) => ({
        id: String(row.id),
        on: asDate(row.evaluated_on) ?? "",
        kind: String(row.kind),
        labelFr: String(row.label_fr ?? ""),
        labelAr: String(row.label_ar ?? ""),
        validates: Boolean(row.validates),
        gradeValue: asNumber(row.grade_value),
        portion: portionOf(row),
      }));
    const presence: PresenceFact[] = ((data.presence as Record<string, unknown>[] | undefined) ?? []).map((row) => {
      const mark = asText(row.status);
      return {
        learnerId: "self",
        date: asDate(row.session_date) ?? "",
        sessionId: String(row.session_id),
        held: row.cancelled !== true && row.held === true,
        absent: mark === "absent",
        excused: mark === "excused",
      };
    });
    const grades: GradeStep[] = ((data.grades as Record<string, unknown>[] | undefined) ?? []).map((row) => ({
      value: Number(row.value),
      labelFr: String(row.label_fr ?? ""),
      labelAr: String(row.label_ar ?? ""),
    }));

    const establishmentId = String(data.establishment_id ?? "");
    const mushaf = establishmentId ? await mushafOf(db, establishmentId) : undefined;
    const covering = [
      ...priorCovering(parseAcquiredHizbs(data.acquired_hizbs), parseAcquiredDirection(data.acquired_direction)),
      ...recitations
        .filter((row) => row.kind === "new" && row.validates && (row.portion.mode === "athman" || row.portion.mode === "verse"))
        .map((row) => ({ kind: "new", validates: true, portion: row.portion })),
    ];
    const cells = hizbBoard(covering, parsePace(data.pace_denominator), mushaf);
    const delay = Number(data.revision_delay_days);
    const board = applyRevisionAlert(cells, lastActivityByHizb(recitations), today, Number.isInteger(delay) && delay >= 1 ? delay : 30);
    return { status: "ok", today, board, recitations, presence, grades };
  });
}

/** Hizbs a family may declare as revised: acquired at the centre or before enrolment (due ones included). */
export function revisableHizbs(board: { number: number; tone: string }[]): number[] {
  return board.filter((cell) => cell.tone === "acquired" || cell.tone === "due").map((cell) => cell.number);
}
