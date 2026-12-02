import { asDate, asNumber, asText } from "@/lib/db/map";
import { portionHizbs } from "@/modules/quran/evaluation";
import { formatRecitation } from "@/modules/quran/format";
import type { Learner } from "@/lib/types";
import { read } from "./context";
import { type HomeLine, homeLines } from "./home-revisions";
import { portionOf } from "./sessions";
import { LEARNER_SQL, attachGroups, attachLevels, learnerOf } from "./shared";

export type PortalExam = {
  id: string;
  on: string;
  tierFr: string;
  tierAr: string;
  labelFr: string;
  labelAr: string;
  passed: boolean;
};

export type PortalGrade = {
  id: string;
  on: string;
  kind: "new" | "revision";
  hizbs: string;
  labelFr: string;
  labelAr: string;
  lineFr: string;
  lineAr: string;
};

export type PortalRevision = {
  hizb: number;
  on: string;
  labelFr: string;
  labelAr: string;
  lineFr: string;
  lineAr: string;
};

export type PortalAbsence = {
  date: string;
  groupName: string;
  groupNameAr: string | null;
};

export type PortalPayment = {
  id: string;
  receiptNumber: string;
  amountMad: number;
  paidOn: string;
};

export type PortalCard = {
  learner: Learner;
  exams: PortalExam[];
  grades: PortalGrade[];
  revisions: PortalRevision[];
  home: HomeLine[];
  absences: PortalAbsence[];
  payments: PortalPayment[];
};

export function athmanHizbs(row: Record<string, unknown>): number[] {
  if (row.portion_mode !== "athman" || row.unit_start == null || row.unit_end == null) return [];
  const portion = portionOf(row);
  return portion.mode === "athman" ? portionHizbs(portion) : [];
}

function hizbSpan(hizbs: number[]): string {
  if (hizbs.length === 0) return "";
  if (hizbs.length === 1) return String(hizbs[0]);
  return `${hizbs[0]}–${hizbs[hizbs.length - 1]}`;
}

export async function portalCards(): Promise<PortalCard[]> {
  return read(async (db) => {
    const rows = await db.query(`${LEARNER_SQL} order by l.full_name_ar`);
    const learners = await attachLevels(db, await attachGroups(db, rows.map(learnerOf)));
    const cards: PortalCard[] = [];
    for (const learner of learners) {
      const exams = await db.query(
        `select e.id, e.evaluated_on, g.label_fr, g.label_ar, g.value,
                t.label_fr as tier_fr, t.label_ar as tier_ar,
                coalesce(s.pass_min_value, 4) as pass_min
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         left join level_tiers t on t.id = e.level_tier_id
         left join level_settings s on s.establishment_id = e.establishment_id
         where e.learner_id = $1 and e.kind = 'exam' and e.cancelled_at is null
         order by e.evaluated_on desc, e.created_at desc`,
        [learner.id],
      );
      const grades = await db.query(
        `select e.id, e.evaluated_on, e.kind, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, g.label_fr, g.label_ar
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.learner_id = $1 and e.kind in ('new', 'revision') and e.declared_at_home = false and e.cancelled_at is null
         order by e.evaluated_on desc, e.created_at desc
         limit 6`,
        [learner.id],
      );
      const revisionRows = await db.query(
        `select e.evaluated_on, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                e.surah_start, e.ayah_start, e.surah_end, e.ayah_end, g.label_fr, g.label_ar
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.learner_id = $1 and e.kind = 'revision' and e.declared_at_home = false and e.cancelled_at is null
         order by e.evaluated_on desc, e.created_at desc
         limit 200`,
        [learner.id],
      );
      const revisions = new Map<number, PortalRevision>();
      for (const row of revisionRows) {
        const portion = portionOf(row);
        const lineFr = formatRecitation(portion, String(row.label_fr), "fr");
        const lineAr = formatRecitation(portion, String(row.label_ar), "ar");
        const hizbs = portion.mode === "verse" ? [portion.hizb] : athmanHizbs(row);
        for (const hizb of hizbs) {
          if (revisions.has(hizb)) continue;
          revisions.set(hizb, {
            hizb,
            on: asDate(row.evaluated_on) ?? "",
            labelFr: String(row.label_fr),
            labelAr: String(row.label_ar),
            lineFr,
            lineAr,
          });
        }
      }
      const homeRows = await db.query(
        `select e.evaluated_on, e.home_status, e.portion_mode, e.unit_denominator, e.unit_start, e.unit_end, e.unit_parts,
                e.declared_at_home, g.validates
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.learner_id = $1 and e.declared_at_home
         order by e.evaluated_on desc, e.created_at desc
         limit 40`,
        [learner.id],
      );
      const absences = await db.query(
        `select s.session_date, n.name, n.name_ar
         from attendance_marks am
         join class_sessions s on s.id = am.session_id
         join lateral private.group_label(s.group_id) n on true
         where am.learner_id = $1 and am.status = 'absent'
         order by s.session_date desc
         limit 8`,
        [learner.id],
      );
      const payments = await db.query(
        `select id, receipt_number, amount_mad, paid_on
         from payments
         where learner_id = $1
            or ($2::uuid is not null and guardian_id = $2 and learner_id is null)
         order by paid_on desc, created_at desc
         limit 8`,
        [learner.id, learner.guardianId],
      );
      cards.push({
        learner,
        exams: exams.map((row) => ({
          id: String(row.id),
          on: asDate(row.evaluated_on) ?? "",
          tierFr: String(row.tier_fr ?? ""),
          tierAr: String(row.tier_ar ?? ""),
          labelFr: String(row.label_fr),
          labelAr: String(row.label_ar),
          passed: asNumber(row.value) >= asNumber(row.pass_min),
        })),
        grades: grades.map((row) => {
          const portion = portionOf(row);
          return {
            id: String(row.id),
            on: asDate(row.evaluated_on) ?? "",
            kind: row.kind === "revision" ? "revision" as const : "new" as const,
            hizbs: hizbSpan(portion.mode === "verse" ? [portion.hizb] : athmanHizbs(row)),
            labelFr: String(row.label_fr),
            labelAr: String(row.label_ar),
            lineFr: formatRecitation(portion, String(row.label_fr), "fr"),
            lineAr: formatRecitation(portion, String(row.label_ar), "ar"),
          };
        }),
        revisions: [...revisions.values()].sort((a, b) => a.hizb - b.hizb),
        home: homeLines(homeRows),
        absences: absences.map((row) => ({
          date: asDate(row.session_date) ?? "",
          groupName: String(row.name ?? ""),
          groupNameAr: asText(row.name_ar),
        })),
        payments: payments.map((row) => ({
          id: String(row.id),
          receiptNumber: String(row.receipt_number),
          amountMad: asNumber(row.amount_mad),
          paidOn: asDate(row.paid_on) ?? "",
        })),
      });
    }
    return cards;
  });
}

export async function learnerPortalAccess(learnerId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select l.kind::text as kind,
              l.profile_id as learner_profile,
              g.profile_id as guardian_profile,
              lp.active as learner_active,
              gp.active as guardian_active,
              private.portal_login_email(l.profile_id) as learner_email,
              private.portal_login_email(g.profile_id) as guardian_email
       from learners l
       left join guardians g on g.id = l.guardian_id
       left join profiles lp on lp.id = l.profile_id
       left join profiles gp on gp.id = g.profile_id
       where l.id = $1`,
      [learnerId],
    );
    const row = rows[0];
    if (!row) return null;
    const kind = String(row.kind) === "adult" ? "adult" : "child";
    const email = kind === "adult" ? asText(row.learner_email) : asText(row.guardian_email);
    const opened = kind === "adult" ? Boolean(row.learner_profile) : Boolean(row.guardian_profile);
    const profileId = kind === "adult" ? asText(row.learner_profile) : asText(row.guardian_profile);
    const active = kind === "adult" ? row.learner_active !== false : row.guardian_active !== false;
    return { kind, opened, email, profileId, active } as const;
  });
}
