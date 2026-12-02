import type { Locale } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n/translate";
import { formatRecitationPart, recitationGrade } from "@/modules/quran/format";
import { formatHomeRevisionHizbs } from "@/modules/quran/home-revision";
import { portionHizbs, type AthmanPortion } from "@/modules/quran/evaluation";
import type { Portion } from "@/modules/quran/evaluation";

/** 1.2.4a: the operations journal written as plain sentences (no table name, no identifier). */

export type AuditCategory = "presence" | "recitation" | "learner" | "payment" | "session" | "other";
export const AUDIT_CATEGORIES: AuditCategory[] = ["presence", "recitation", "learner", "payment", "session", "other"];

export type AuditRow = {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  actorId: string | null;
  actorName: string | null;
  actorNameAr: string | null;
  summary: unknown;
};

type Person = { fullName: string; fullNameAr: string | null };
export type AuditLookups = {
  learners: Map<string, Person>;
  people: Map<string, Person>;
  sessions: Map<string, { date: string; groupId: string }>;
  groups: Map<string, { name: string; nameAr: string | null }>;
  grades: Map<string, { labelFr: string; labelAr: string }>;
};

export type AuditChange = { field: string; before: string; after: string };
export type AuditLine = {
  id: string;
  category: AuditCategory;
  actorId: string | null;
  who: string;
  text: string;
  detail: string | null;
  context: string | null;
  changes: AuditChange[];
  at: string;
  badge?: string;
};

type Json = Record<string, unknown>;

const QUIET = new Set([
  "id",
  "establishment_id",
  "created_at",
  "updated_at",
  "recorded_by",
  "marked_by",
  "marked_at",
  "created_by",
  "updated_by",
  "cancelled_by",
  "profile_id",
  "search",
]);

function obj(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

function str(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function pick(person: Person | undefined, locale: Locale): string {
  if (!person) return "";
  return locale === "ar" ? person.fullNameAr?.trim() || person.fullName : person.fullName || person.fullNameAr || "";
}

function day(iso: string, locale: Locale): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale === "ar" ? "ar-MA" : "fr-MA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function portionOf(row: Json): Portion | null {
  const mode = str(row.portion_mode);
  const num = (key: string) => Number(row[key]);
  if (mode === "verse") {
    return {
      mode: "verse",
      hizb: num("unit_start"),
      verseFrom: num("ayah_start"),
      verseTo: num("ayah_end"),
      ...(row.surah_start != null && row.surah_end != null ? { surahFrom: num("surah_start"), surahTo: num("surah_end") } : {}),
    } as Portion;
  }
  if (mode === "ayah") {
    return { mode: "ayah", surahStart: num("surah_start"), ayahStart: num("ayah_start"), surahEnd: num("surah_end"), ayahEnd: num("ayah_end") } as Portion;
  }
  if (mode === "athman" || row.unit_denominator != null) {
    const denominator = num("unit_denominator");
    if (![1, 2, 4, 8, 16].includes(denominator)) return null;
    const parts = Array.isArray(row.unit_parts) ? (row.unit_parts as unknown[]).map(Number) : undefined;
    return {
      mode: "athman",
      denominator,
      start: num("unit_start"),
      end: num("unit_end"),
      ...(parts && parts.length ? { parts } : {}),
    } as Portion;
  }
  return null;
}

function isHomeRevision(row: Json): boolean {
  return row.declared_at_home === true || row.declared_at_home === "true";
}

function recitationText(row: Json, lookups: AuditLookups, t: Translator, locale: Locale): string {
  const portion = portionOf(row);
  let part = "";
  try {
    if (isHomeRevision(row) && portion && portion.mode === "athman") {
      part = formatHomeRevisionHizbs(portionHizbs(portion as AthmanPortion), locale);
    } else {
      part = portion ? formatRecitationPart(portion, locale) : "";
    }
  } catch {
    part = "";
  }
  const grade = lookups.grades.get(str(row.grade_id));
  const gradeText = grade ? recitationGrade(grade.labelFr, grade.labelAr, locale) : "";
  const kind = str(row.kind);
  const kindText = isHomeRevision(row)
    ? t("home.badge")
    : t(kind === "revision" ? "dashboard.kindRevision" : kind === "exam" ? "dashboard.kindExam" : "dashboard.kindNew");
  const sep = locale === "ar" ? "، " : ", ";
  return [kindText + (part ? ` : ${part}` : ""), gradeText].filter(Boolean).join(sep);
}

function sessionContext(sessionId: string, lookups: AuditLookups, t: Translator, locale: Locale, fallbackDate?: string): string | null {
  const session = lookups.sessions.get(sessionId);
  const date = session?.date || fallbackDate || "";
  const group = session ? lookups.groups.get(session.groupId) : undefined;
  const circle = group ? (locale === "ar" ? group.nameAr?.trim() || group.name : group.name) : "";
  const parts = [circle ? t("audit.ctxCircle", { name: circle }) : "", date ? t("audit.ctxSession", { date: day(date, locale) }) : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

const LEARNER_FIELDS = [
  "full_name",
  "full_name_ar",
  "status",
  "phone",
  "birth_date",
  "gender",
  "kind",
  "enrollment_date",
  "left_on",
  "monthly_fee_mad",
  "billing_mode",
  "pace_denominator",
  "starting_level",
  "guardian_id",
  "notes",
];

function valueText(entity: string, field: string, value: unknown, lookups: AuditLookups, t: Translator, locale: Locale): string {
  if (value == null || value === "") return t("common.none");
  const raw = str(value);
  if (field === "status" && entity === "attendance") return t(`attendance.${raw}`);
  if (field === "status" && entity === "learner") return t(`learner.${raw}`);
  if (field === "pace_denominator") return `1/${raw}`;
  if (field === "gender") return t(`gender.${raw}`);
  if (field === "kind" && entity === "learner") return t(raw === "child" ? "learner.child" : "learner.adult");
  if (field === "billing_mode") return t(raw === "household" ? "learner.household" : "learner.individual");
  if (field === "method") return t(raw === "cash" ? "payment.cash" : "payment.transfer");
  if (field === "active" || typeof value === "boolean") return t(value ? "common.yes" : "common.no");
  if (field.endsWith("_mad")) return `${Number(raw).toLocaleString(locale === "ar" ? "ar-MA" : "fr-MA")} ${t("common.mad")}`;
  if (field === "teacher_id" || field === "guardian_id") return pick(lookups.people.get(raw), locale) || t("audit.someone");
  if (/^\d{4}-\d{2}-\d{2}/.test(raw) && (field.endsWith("_on") || field.endsWith("_date") || field.endsWith("_at"))) return day(raw, locale);
  return raw.length > 60 ? `${raw.slice(0, 57)}…` : raw;
}

function diff(entity: string, before: Json, after: Json, fields: string[] | null, lookups: AuditLookups, t: Translator, locale: Locale): AuditChange[] {
  const keys = fields ?? [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changes: AuditChange[] = [];
  for (const key of keys) {
    if (QUIET.has(key) || key.endsWith("_id") && !["teacher_id", "guardian_id"].includes(key)) continue;
    if (same(before[key], after[key])) continue;
    const label = t(`audit.field.${key}`);
    changes.push({
      field: label === `audit.field.${key}` ? t("audit.field.other") : label,
      before: valueText(entity, key, before[key], lookups, t, locale),
      after: valueText(entity, key, after[key], lookups, t, locale),
    });
  }
  return changes;
}

/** Plain sentence of one journal row, or null when the save changed nothing visible (présent -> présent). */
export function describeAudit(row: AuditRow, lookups: AuditLookups, t: Translator, locale: Locale): AuditLine | null {
  const summary = obj(row.summary);
  const isUpdate = row.action === "update";
  const before = isUpdate ? obj(summary.before) : {};
  const after = isUpdate ? obj(summary.after) : {};
  const data = isUpdate ? after : summary;
  const who = pick(row.actorName ? { fullName: row.actorName, fullNameAr: row.actorNameAr } : undefined, locale) || t("audit.system");
  const base = { id: row.id, actorId: row.actorId, who, at: row.createdAt, detail: null as string | null, context: null as string | null, changes: [] as AuditChange[] };
  const learner = () => pick(lookups.learners.get(str(data.learner_id)), locale) || t("audit.someLearner");
  const act = (key: string, vars: Record<string, string> = {}) => t(`audit.s.${key}`, vars);

  switch (row.entity) {
    case "attendance": {
      const context = sessionContext(str(data.session_id), lookups, t, locale);
      if (isUpdate) {
        if (same(before.status, after.status)) return null;
        return {
          ...base,
          category: "presence",
          text: act("presenceUpdate", { learner: learner() }),
          context,
          changes: [{ field: t("audit.field.status"), before: valueText("attendance", "status", before.status, lookups, t, locale), after: valueText("attendance", "status", after.status, lookups, t, locale) }],
        };
      }
      return {
        ...base,
        category: "presence",
        text: act(row.action === "delete" ? "presenceDelete" : "presenceCreate", {
          learner: learner(),
          status: valueText("attendance", "status", data.status, lookups, t, locale),
        }),
        context,
      };
    }
    case "evaluation": {
      const context = sessionContext(str(data.session_id), lookups, t, locale, str(data.evaluated_on));
      const badge = isHomeRevision(isUpdate ? after : data) || isHomeRevision(before) ? t("home.badge") : undefined;
      if (isUpdate) {
        const wasCancelled = before.cancelled_at != null;
        const isCancelled = after.cancelled_at != null;
        if (!wasCancelled && isCancelled) {
          return { ...base, category: "recitation", text: act("recitationCancel", { learner: learner() }), detail: recitationText(after, lookups, t, locale), context, changes: after.cancel_reason ? [{ field: t("life.reason"), before: "", after: str(after.cancel_reason) }] : [], badge };
        }
        if (wasCancelled && !isCancelled) {
          return { ...base, category: "recitation", text: act("recitationRestore", { learner: learner() }), detail: recitationText(after, lookups, t, locale), context, badge };
        }
        const was = recitationText(before, lookups, t, locale);
        const now = recitationText(after, lookups, t, locale);
        const comment = !same(before.comment, after.comment);
        if (was === now && !comment) return null;
        const changes: AuditChange[] = [];
        if (was !== now) changes.push({ field: t("audit.field.recitation"), before: was, after: now });
        if (comment) changes.push({ field: t("audit.field.comment"), before: valueText("evaluation", "comment", before.comment, lookups, t, locale), after: valueText("evaluation", "comment", after.comment, lookups, t, locale) });
        return { ...base, category: "recitation", text: act("recitationUpdate", { learner: learner() }), context, changes, badge };
      }
      return {
        ...base,
        category: "recitation",
        text: act(row.action === "delete" ? "recitationDelete" : "recitationCreate", { learner: learner() }),
        detail: recitationText(data, lookups, t, locale),
        context,
        badge,
      };
    }
    case "learner": {
      const name = pick({ fullName: str(data.full_name), fullNameAr: str(data.full_name_ar) || null }, locale) || t("audit.someLearner");
      if (isUpdate) {
        const changes = diff("learner", before, after, LEARNER_FIELDS, lookups, t, locale);
        if (changes.length === 0) return null;
        return { ...base, category: "learner", text: act("learnerUpdate", { name }), changes };
      }
      return { ...base, category: "learner", text: act(row.action === "delete" ? "learnerDelete" : "learnerCreate", { name }) };
    }
    case "payment": {
      const vars = {
        receipt: str(data.receipt_number),
        payer: str(data.payer_name),
        amount: valueText("payment", "amount_mad", data.amount_mad, lookups, t, locale),
      };
      if (isUpdate) {
        if (before.cancelled_at == null && after.cancelled_at != null) return { ...base, category: "payment", text: act("paymentCancel", vars) };
        if (before.cancelled_at != null && after.cancelled_at == null) return { ...base, category: "payment", text: act("paymentRestore", vars) };
        const changes = diff("payment", before, after, ["amount_mad", "paid_on", "payer_name", "method", "notes"], lookups, t, locale);
        if (changes.length === 0) return null;
        return { ...base, category: "payment", text: act("paymentUpdate", vars), changes };
      }
      return { ...base, category: "payment", text: act(row.action === "delete" ? "paymentDelete" : "paymentCreate", vars) };
    }
    case "allocation": {
      if (isUpdate && same(before.amount_mad, after.amount_mad) && same(before.period_month, after.period_month) && same(before.period_year, after.period_year)) return null;
      const target = pick(lookups.learners.get(str(data.learner_id)), locale) || pick(lookups.people.get(str(data.guardian_id)), locale) || t("audit.someone");
      const month = `${String(data.period_month ?? "").padStart(2, "0")}/${str(data.period_year)}`;
      return {
        ...base,
        category: "payment",
        text: act(row.action === "delete" ? "allocationDelete" : "allocationCreate", {
          amount: valueText("allocation", "amount_mad", data.amount_mad, lookups, t, locale),
          month,
          name: target,
        }),
      };
    }
    case "session": {
      const group = lookups.groups.get(str(data.group_id));
      const circle = group ? (locale === "ar" ? group.nameAr?.trim() || group.name : group.name) : "";
      const vars = { date: day(str(data.session_date), locale) };
      const context = circle ? t("audit.ctxCircle", { name: circle }) : null;
      if (isUpdate) {
        if (before.cancelled_at == null && after.cancelled_at != null) {
          return { ...base, category: "session", text: act("sessionCancel", vars), context, changes: after.cancel_reason ? [{ field: t("life.reason"), before: "", after: str(after.cancel_reason) }] : [] };
        }
        if (before.cancelled_at != null && after.cancelled_at == null) return { ...base, category: "session", text: act("sessionRestore", vars), context };
        const changes = diff("session", before, after, ["session_date", "teacher_id", "notes"], lookups, t, locale);
        if (changes.length === 0) return null;
        return { ...base, category: "session", text: act("sessionUpdate", vars), context, changes };
      }
      return { ...base, category: "session", text: act(row.action === "delete" ? "sessionDelete" : "sessionCreate", vars), context };
    }
    default: {
      const label =
        pick({ fullName: str(data.full_name || data.name || data.label_fr), fullNameAr: str(data.full_name_ar || data.name_ar || data.label_ar) || null }, locale);
      const thing = t(`audit.thing.${row.entity}`);
      const what = thing === `audit.thing.${row.entity}` ? t("audit.thing.other") : thing;
      const changes = isUpdate ? diff(row.entity, before, after, null, lookups, t, locale) : [];
      if (isUpdate && changes.length === 0) return null;
      return {
        ...base,
        category: "other",
        text: act(row.action === "delete" ? "otherDelete" : isUpdate ? "otherUpdate" : "otherCreate", { what, name: label ? ` « ${label} »` : "" }),
        changes,
      };
    }
  }
}

/** Identifiers a page must resolve to names before describing rows. */
export function auditReferences(rows: AuditRow[]) {
  const learners = new Set<string>();
  const people = new Set<string>();
  const sessions = new Set<string>();
  const groups = new Set<string>();
  const grades = new Set<string>();
  for (const row of rows) {
    const summary = obj(row.summary);
    for (const part of row.action === "update" ? [obj(summary.before), obj(summary.after)] : [summary]) {
      if (part.learner_id) learners.add(str(part.learner_id));
      if (part.guardian_id) people.add(str(part.guardian_id));
      if (part.teacher_id) people.add(str(part.teacher_id));
      if (part.session_id) sessions.add(str(part.session_id));
      if (part.group_id) groups.add(str(part.group_id));
      if (part.grade_id) grades.add(str(part.grade_id));
    }
  }
  return { learners: [...learners], people: [...people], sessions: [...sessions], groups: [...groups], grades: [...grades] };
}
