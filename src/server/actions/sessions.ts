"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { withUser, type Db } from "@/lib/db/client";
import { portionFromParts } from "@/modules/quran/evaluation";
import { isRevisionPortion } from "@/modules/quran/revision";
import { sessionDateAllowed } from "@/lib/session-date";
import { canWriteDirectory, requireProfile } from "../queries";
import { centerManager, fail, isNextRedirect, paceOf, reasonOrFail, text } from "./_shared";

/** 1.2.2: the teacher's « Séance d'aujourd'hui » opens today's session of the circle, creating it if needed. */
export async function openTodaySession(formData: FormData) {
  const ctx = await requireProfile();
  const groupId = text(formData, "group_id");
  const date = ctx.today.iso;
  const back = `/groups/${groupId}`;
  if (!["teacher", "center_admin", "super_admin"].includes(ctx.profile.role)) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      if (ctx.profile.role === "teacher") {
        const owned = await db.query(`select 1 as ok from groups where id = $1 and teacher_id = $2`, [groupId, ctx.session.userId]);
        if (!owned.length) throw new Error("forbidden");
      }
      await db.query(
        `insert into class_sessions (group_id, session_date, teacher_id)
         values ($1, $2, $3)
         on conflict (group_id, session_date) do nothing`,
        [groupId, date, ctx.session.userId],
      );
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  redirect(`/sessions?group=${groupId}&date=${date}`);
}

export async function saveSessionSheet(formData: FormData) {
  const ctx = await requireProfile();
  const groupId = text(formData, "group_id");
  const date = text(formData, "date");
  const intent = text(formData, "intent") || "attendance";
  const learnerFocus = text(formData, "learner_id");
  const hizbBack = text(formData, "return_hizb");
  const sheet = `/sessions?group=${groupId}&date=${date}`;
  if (!sessionDateAllowed(date, ctx.today.iso)) fail(`/sessions?group=${groupId}`, new Error("invalid"));
  const advance = learnerFocus ? `/sessions/learner?group=${groupId}&date=${date}&learner=${learnerFocus}` : sheet;
  const back =
    intent === "attendance" || intent === "recite" || intent === "no_recitation"
      ? sheet
      : hizbBack
        ? `${advance}&hizb=${hizbBack}`
        : advance;
  if (!["teacher", "center_admin", "super_admin"].includes(ctx.profile.role)) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      if (ctx.profile.role === "teacher") {
        const owned = await db.query(`select 1 as ok from groups where id = $1 and teacher_id = $2`, [
          groupId,
          ctx.session.userId,
        ]);
        if (!owned.length) throw new Error("forbidden");
      }
      if (intent === "pace") {
        if (!learnerFocus) throw new Error("invalid");
        const paced = await db.query<{ id: string }>(
          `update learners set pace_denominator = $2 where id = $1 returning id`,
          [learnerFocus, paceOf(formData)],
        );
        if (!paced.length) throw new Error("forbidden");
        return;
      }
      const closed = await db.query(
        `select 1 as ok from class_sessions where group_id = $1 and session_date = $2::date and cancelled_at is not null`,
        [groupId, date],
      );
      if (closed.length) throw new Error("session_cancelled");
      const sessions = await db.query<{ id: string }>(
        `insert into class_sessions (group_id, session_date, teacher_id)
         values ($1, $2, $3)
         on conflict (group_id, session_date) do update set session_date = excluded.session_date
         returning id`,
        [groupId, date, ctx.session.userId],
      );
      const sessionId = String(sessions[0].id);
      if (intent === "passage") {
        if (!learnerFocus) throw new Error("invalid");
        await insertPassage(db, formData, sessionId, learnerFocus, date);
        await markPresentIfEmpty(db, sessionId, learnerFocus);
        return;
      }
      if (intent === "recite") {
        if (!learnerFocus) throw new Error("invalid");
        await markPresentIfEmpty(db, sessionId, learnerFocus);
        return;
      }
      // 1.6.2: « présent, n'a pas récité » completes the learner's answer for the session.
      if (intent === "no_recitation") {
        if (!learnerFocus) throw new Error("invalid");
        await db.query(
          `insert into attendance_marks (session_id, learner_id, status, no_recitation)
           values ($1, $2, 'present', true)
           on conflict (session_id, learner_id) do update
             set status = case when attendance_marks.status = 'late' then attendance_marks.status else 'present' end,
                 no_recitation = true`,
          [sessionId, learnerFocus],
        );
        return;
      }
      if (intent === "revisions") {
        if (!learnerFocus) throw new Error("invalid");
        await syncRevisions(db, formData, sessionId, learnerFocus, date);
        await markPresentIfEmpty(db, sessionId, learnerFocus);
        return;
      }
      for (const learnerId of text(formData, "learner_ids").split(",").filter(Boolean)) {
        const status = text(formData, `status_${learnerId}`);
        if (["present", "absent", "late", "excused"].includes(status)) {
          await db.query(
            `insert into attendance_marks (session_id, learner_id, status)
             values ($1, $2, $3)
             on conflict (session_id, learner_id) do update
               set status = excluded.status,
                   no_recitation = case when excluded.status in ('absent', 'excused') then false else attendance_marks.no_recitation end`,
            [sessionId, learnerId, status],
          );
        }
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  revalidatePath("/reports");
  revalidatePath("/learners");
  if (intent === "attendance" || intent === "no_recitation") redirect(`${sheet}&saved=1`);
  if (intent === "recite") redirect(`${advance}&recite=1`);
  if (intent === "pace") redirect(hizbBack ? `${advance}&hizb=${hizbBack}` : advance);
  redirect(`${advance}&saved=1`);
}

async function markPresentIfEmpty(db: Db, sessionId: string, learnerId: string) {
  await db.query(
    `insert into attendance_marks (session_id, learner_id, status)
     values ($1, $2, 'present')
     on conflict (session_id, learner_id) do update
       set status = case
         when attendance_marks.status in ('late', 'excused') then attendance_marks.status
         else 'present'
       end`,
    [sessionId, learnerId],
  );
}

async function insertPassage(
  db: Db,
  formData: FormData,
  sessionId: string,
  learnerId: string,
  date: string,
) {
  const kind = text(formData, "kind") === "revision" ? "revision" : "new";
  const gradeId = text(formData, "grade");
  const comment = text(formData, "comment");
  if (!gradeId) throw new Error("invalid");
  if (text(formData, "mode") === "verse") {
    const hizb = numberOrNull(formData, "hizb");
    const verseFrom = numberOrNull(formData, "verse_from");
    const verseTo = numberOrNull(formData, "verse_to");
    const surahFrom = numberOrNull(formData, "surah_from");
    const surahTo = numberOrNull(formData, "surah_to");
    const withSurahs = Boolean(surahFrom && surahTo);
    if ((surahFrom && !surahTo) || (!surahFrom && surahTo)) throw new Error("invalid");
    if (
      withSurahs &&
      (!Number.isInteger(surahFrom) ||
        !Number.isInteger(surahTo) ||
        surahFrom! < 1 ||
        surahTo! > 114 ||
        surahTo! < surahFrom! ||
        (surahTo === surahFrom && (verseTo ?? 0) < (verseFrom ?? 0)))
    ) {
      throw new Error("invalid");
    }
    if (
      !hizb ||
      !verseFrom ||
      !verseTo ||
      !Number.isInteger(hizb) ||
      !Number.isInteger(verseFrom) ||
      !Number.isInteger(verseTo) ||
      hizb < 1 ||
      hizb > 60 ||
      verseFrom < 1 ||
      verseTo < 1 ||
      (!withSurahs && verseTo < verseFrom) ||
      verseFrom > 400 ||
      verseTo > 400
    ) {
      throw new Error("invalid");
    }
    await upsertEvaluation(db, {
      sessionId,
      learnerId,
      date,
      kind,
      gradeId,
      comment,
      mode: "verse",
      hizb,
      verseFrom,
      verseTo,
      ...(withSurahs ? { surahStart: surahFrom!, surahEnd: surahTo! } : {}),
    });
    return;
  }
  if (text(formData, "mode") === "ayah") {
    const surahStart = numberOrNull(formData, "surah_start");
    const ayahStart = numberOrNull(formData, "ayah_start");
    const surahEnd = numberOrNull(formData, "surah_end");
    const ayahEnd = numberOrNull(formData, "ayah_end");
    if (!surahStart || !ayahStart || !surahEnd || !ayahEnd) throw new Error("invalid");
    await upsertEvaluation(db, {
      sessionId,
      learnerId,
      date,
      kind,
      gradeId,
      comment,
      mode: "ayah",
      surahStart,
      ayahStart,
      surahEnd,
      ayahEnd,
    });
    return;
  }
  const denominator = paceOf(formData, "denom");
  const hizb = numberOrNull(formData, "hizb");
  const locals = text(formData, "parts")
    .split(",")
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value));
  // 1.2.3: several parts of the hizb may be recited at once.
  if (!hizb || locals.length < 1) throw new Error("invalid");
  const portion = portionFromParts(denominator, hizb, locals);
  if (!portion) throw new Error("invalid");
  const paced = await db.query<{ id: string }>(
    `update learners set pace_denominator = $2 where id = $1 returning id`,
    [learnerId, denominator],
  );
  if (!paced.length) throw new Error("forbidden");
  if (kind === "revision") {
    const existing = await db.query<{ id: string }>(
      `select id from quran_evaluations
       where session_id = $1 and learner_id = $2 and kind = 'revision' and cancelled_at is null
         and unit_denominator = $3 and unit_start = $4 and unit_end = $5`,
      [sessionId, learnerId, portion.denominator, portion.start, portion.end],
    );
    if (existing.length) {
      await db.query(`update quran_evaluations set grade_id = $2, comment = $3, unit_parts = $4 where id = $1`, [
        existing[0].id,
        gradeId,
        comment || null,
        portion.parts ?? null,
      ]);
      return;
    }
  }
  await upsertEvaluation(db, {
    sessionId,
    learnerId,
    date,
    kind,
    gradeId,
    comment,
    mode: "athman",
    denominator: portion.denominator,
    unitStart: portion.start,
    unitEnd: portion.end,
    parts: portion.parts,
  });
}

async function syncRevisions(
  db: Db,
  formData: FormData,
  sessionId: string,
  learnerId: string,
  date: string,
) {
  const denominator = Number(text(formData, "rev_denom"));
  if (!isRevisionPortion(denominator)) throw new Error("invalid");
  const seen = new Set<string>();
  const rows: { hizb: number; part: number; gradeId: string; comment: string }[] = [];
  for (const value of formData.getAll(`rev_portion_${learnerId}`).map(String)) {
    const [hizbRaw, partRaw] = value.split(":");
    const hizb = Number(hizbRaw);
    const part = Number(partRaw);
    if (!Number.isInteger(hizb) || hizb < 1 || hizb > 60) throw new Error("invalid");
    if (!Number.isInteger(part) || part < 1 || part > denominator) throw new Error("invalid");
    const key = `${hizb}:${part}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const gradeId = text(formData, `grade_${learnerId}_${hizb}_${part}`);
    if (!gradeId) throw new Error("invalid");
    rows.push({ hizb, part, gradeId, comment: text(formData, `comment_${learnerId}_${hizb}_${part}`) });
  }
  if (rows.length === 0) throw new Error("invalid");
  const kept = new Set<string>();
  for (const row of rows) {
    const portion = portionFromParts(denominator, row.hizb, [row.part]);
    if (!portion) throw new Error("invalid");
    kept.add(`${portion.denominator}:${portion.start}:${portion.end}`);
    const existing = await db.query<{ id: string }>(
      `select id from quran_evaluations
       where session_id = $1 and learner_id = $2 and kind = 'revision' and cancelled_at is null
         and declared_at_home is not true
         and unit_denominator = $3 and unit_start = $4 and unit_end = $5`,
      [sessionId, learnerId, portion.denominator, portion.start, portion.end],
    );
    if (existing.length) {
      await db.query(`update quran_evaluations set grade_id = $2, comment = $3, unit_parts = $4 where id = $1`, [
        existing[0].id,
        row.gradeId,
        row.comment || null,
        portion.parts ?? null,
      ]);
      continue;
    }
    await upsertEvaluation(db, {
      sessionId,
      learnerId,
      date,
      kind: "revision",
      gradeId: row.gradeId,
      comment: row.comment,
      mode: "athman",
      denominator: portion.denominator,
      unitStart: portion.start,
      unitEnd: portion.end,
      parts: portion.parts,
    });
  }
  for (const token of formData.getAll(`rev_loaded_${learnerId}`).map(String)) {
    const [denomRaw, startRaw, endRaw] = token.split(":");
    const denom = Number(denomRaw);
    const start = Number(startRaw);
    const end = Number(endRaw);
    if (!isRevisionPortion(denom) || !Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (kept.has(`${denom}:${start}:${end}`)) continue;
    await db.query(
      `delete from quran_evaluations
       where session_id = $1 and learner_id = $2 and kind = 'revision' and cancelled_at is null
         and declared_at_home is not true
         and unit_denominator = $3 and unit_start = $4 and unit_end = $5`,
      [sessionId, learnerId, denom, start, end],
    );
  }
}

async function upsertEvaluation(
  db: Db,
  input: {
    sessionId: string;
    learnerId: string;
    date: string;
    kind: string;
    gradeId: string;
    comment: string;
    mode: "athman" | "ayah" | "verse";
    denominator?: number;
    unitStart?: number;
    unitEnd?: number;
    parts?: number[];
    surahStart?: number;
    ayahStart?: number;
    surahEnd?: number;
    ayahEnd?: number;
    hizb?: number;
    verseFrom?: number;
    verseTo?: number;
  },
) {
  const verse = input.mode === "verse";
  await db.query(
    `insert into quran_evaluations (
       learner_id, session_id, evaluated_on, kind, portion_mode,
       unit_denominator, unit_start, unit_end, unit_parts, surah_start, ayah_start, surah_end, ayah_end,
       grade_id, comment
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      input.learnerId,
      input.sessionId,
      input.date,
      input.kind,
      input.mode,
      input.mode === "athman" ? input.denominator : null,
      input.mode === "athman" ? input.unitStart : verse ? input.hizb : null,
      input.mode === "athman" ? input.unitEnd : verse ? input.hizb : null,
      input.mode === "athman" ? (input.parts ?? null) : null,
      input.mode === "ayah" ? input.surahStart : verse ? (input.surahStart ?? null) : null,
      input.mode === "ayah" ? input.ayahStart : verse ? input.verseFrom : null,
      input.mode === "ayah" ? input.surahEnd : verse ? (input.surahEnd ?? null) : null,
      input.mode === "ayah" ? input.ayahEnd : verse ? input.verseTo : null,
      input.gradeId,
      input.comment || null,
    ],
  );
}

function numberOrNull(formData: FormData, key: string) {
  const value = text(formData, key);
  if (!value) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export async function deleteSession(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const groupId = text(formData, "group_id");
  const date = text(formData, "date");
  const back = `/sessions?group=${groupId}&date=${date}`;
  if (!["teacher", "center_admin", "super_admin"].includes(ctx.profile.role) || !id) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from class_sessions where id = $1 returning id`, [id]);
      if (!removed.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  redirect(back);
}

export async function cancelSession(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const groupId = text(formData, "group_id");
  const date = text(formData, "date");
  const back = `/sessions?group=${groupId}&date=${date}`;
  if (!["teacher", "center_admin", "super_admin"].includes(ctx.profile.role) || !id) fail(back, new Error("forbidden"));
  const restore = text(formData, "restore") === "1";
  const reason = restore ? "" : reasonOrFail(formData, back);
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update class_sessions
         set cancelled_at = case when $2::boolean then null else now() end,
             cancel_reason = case when $2::boolean then null else $3 end
         where id = $1
         returning id`,
        [id, restore, reason],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  redirect(back);
}

export async function cancelEvaluation(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const learnerId = text(formData, "learner_id");
  // 1.5.2: back on the progress tab, where the recitation list is (it used to open the profile tab).
  const back = learnerId ? `/learners/${learnerId}?tab=progress` : "/exams";
  // EF-157: a teacher may cancel or restore a recitation; RLS (evaluations_update) keeps it to their own entries.
  if (!canWriteDirectory(ctx.profile.role) || !id) fail(back, new Error("forbidden"));
  const restore = text(formData, "restore") === "1";
  const reason = restore ? "" : reasonOrFail(formData, back);
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update quran_evaluations
         set cancelled_at = case when $2::boolean then null else now() end,
             cancel_reason = case when $2::boolean then null else $3 end
         where id = $1 and declared_at_home = false
         returning id`,
        [id, restore, reason],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/learners");
  revalidatePath("/exams");
  revalidatePath("/sessions");
  redirect(back);
}

export async function markTeacherPresence(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/teachers");
  const date = text(formData, "date");
  const present = text(formData, "present");
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("invalid");
    await withUser(ctx.session.userId, (db) =>
      present === "clear"
        ? db.query(`delete from teacher_attendance where teacher_id = $1 and on_date = $2`, [text(formData, "teacher_id"), date])
        : db.query(
            `insert into teacher_attendance (establishment_id, teacher_id, on_date, present, marked_by)
             values ($1, $2, $3, $4, $5)
             on conflict (teacher_id, on_date) do update set present = excluded.present, marked_by = excluded.marked_by, marked_at = now()`,
            [establishmentId, text(formData, "teacher_id"), date, present === "true", ctx.session.userId],
          ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/teachers");
  redirect(back);
}
