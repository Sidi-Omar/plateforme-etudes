"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { pedagogyTag } from "@/lib/center-cache";
import { withUser } from "@/lib/db/client";
import { canManage, requireProfile } from "../queries";
import { fail, isNextRedirect, text } from "./_shared";

export async function saveGrades(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = ctx.profile.establishmentId || text(formData, "establishment_id");
  if (!canManage(ctx.profile.role) || !establishmentId) fail("/pedagogy", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const ids = formData.getAll("grade_id").map(String);
      for (const id of ids) {
        const labelFr = text(formData, `label_fr_${id}`);
        const labelAr = text(formData, `label_ar_${id}`);
        const value = Number(text(formData, `value_${id}`));
        if (labelFr.length < 2 || labelAr.length < 2 || !Number.isInteger(value)) throw new Error("invalid");
        await db.query(
          `update evaluation_grades
           set label_fr = $2, label_ar = $3, value = $4, validates = $5, active = $6
           where id = $1 and establishment_id = $7`,
          [id, labelFr, labelAr, value, formData.get(`validates_${id}`) === "on", formData.get(`active_${id}`) === "on", establishmentId],
        );
      }
      const labelFr = text(formData, "new_label_fr");
      const labelAr = text(formData, "new_label_ar");
      if (!labelFr && !labelAr) return;
      const value = Number(text(formData, "new_value"));
      if (labelFr.length < 2 || labelAr.length < 2 || !Number.isInteger(value)) throw new Error("invalid");
      const next = await db.query<{ sort_order: number }>(
        `select coalesce(max(sort_order), 0) + 1 as sort_order from evaluation_grades where establishment_id = $1`,
        [establishmentId],
      );
      await db.query(
        `insert into evaluation_grades (establishment_id, sort_order, value, label_fr, label_ar, validates)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          establishmentId,
          Number(next[0]?.sort_order ?? 1),
          value,
          labelFr,
          labelAr,
          formData.get("new_validates") === "on",
        ],
      );
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
  revalidateTag(pedagogyTag(establishmentId));
  revalidatePath("/pedagogy");
  revalidatePath("/sessions");
  redirect("/pedagogy?saved=1");
}

export async function saveLevels(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = ctx.profile.establishmentId ?? text(formData, "establishment_id");
  if (!canManage(ctx.profile.role) || !establishmentId) fail("/pedagogy", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const ids = formData.getAll("tier_id").map(String);
      for (const id of ids) {
        const labelFr = text(formData, `tier_fr_${id}`);
        const labelAr = text(formData, `tier_ar_${id}`);
        const minHizbs = Number(text(formData, `tier_min_${id}`));
        if (!labelFr || !labelAr || !Number.isInteger(minHizbs) || minHizbs < 0) throw new Error("invalid");
        const updated = await db.query(
          `update level_tiers
           set label_fr = $2, label_ar = $3, min_hizbs = $4, active = $6
           where id = $1 and establishment_id = $5
           returning id`,
          [id, labelFr, labelAr, minHizbs, establishmentId, formData.get(`tier_active_${id}`) === "on"],
        );
        if (!updated.length) throw new Error("invalid");
      }
      const passMin = Number(text(formData, "pass_min_value"));
      const staleDays = Number(text(formData, "revision_stale_days"));
      const redoPercent = Number(text(formData, "redo_ratio_percent"));
      const absencePercent = Number(text(formData, "absence_ratio_percent"));
      const absenceStreak = Number(text(formData, "absence_streak"));
      if (
        !Number.isInteger(passMin) ||
        !Number.isInteger(staleDays) ||
        !Number.isInteger(redoPercent) ||
        !Number.isInteger(absencePercent) ||
        !Number.isInteger(absenceStreak) ||
        staleDays < 1 ||
        absenceStreak < 1 ||
        redoPercent < 1 ||
        redoPercent > 100 ||
        absencePercent < 1 ||
        absencePercent > 100
      ) {
        throw new Error("invalid");
      }
      const homeRevisions = formData.get("home_revisions") === "on";
      await db.query(
        `insert into level_settings (
           establishment_id, pass_min_value, revision_stale_days, redo_ratio_percent, absence_ratio_percent, absence_streak,
           home_revisions_enabled
         ) values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (establishment_id) do update set
           pass_min_value = excluded.pass_min_value,
           revision_stale_days = excluded.revision_stale_days,
           redo_ratio_percent = excluded.redo_ratio_percent,
           absence_ratio_percent = excluded.absence_ratio_percent,
           absence_streak = excluded.absence_streak,
           home_revisions_enabled = excluded.home_revisions_enabled`,
        [establishmentId, passMin, staleDays, redoPercent, absencePercent, absenceStreak, homeRevisions],
      );
      const labelFr = text(formData, "new_tier_fr");
      const labelAr = text(formData, "new_tier_ar");
      const minText = text(formData, "new_tier_min");
      if (!labelFr && !labelAr && !minText) return;
      const minHizbs = Number(minText);
      if (!labelFr || !labelAr || !Number.isInteger(minHizbs) || minHizbs < 0) throw new Error("invalid");
      const next = await db.query<{ sort_order: number }>(
        `select coalesce(max(sort_order), 0) + 1 as sort_order
         from level_tiers where establishment_id = $1`,
        [establishmentId],
      );
      await db.query(
        `insert into level_tiers (establishment_id, sort_order, min_hizbs, label_fr, label_ar)
         values ($1, $2, $3, $4, $5)`,
        [establishmentId, Number(next[0]?.sort_order ?? 1), minHizbs, labelFr, labelAr],
      );
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
  revalidateTag(pedagogyTag(establishmentId));
  revalidatePath("/pedagogy");
  revalidatePath("/learners");
  revalidatePath("/exams");
  revalidatePath("/sessions");
  revalidatePath("/follow");
  revalidatePath("/");
  redirect("/pedagogy?levels=1");
}

export async function saveExam(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/exams/new?learner=${learnerId}`;
  if (!["teacher", "center_admin", "super_admin"].includes(ctx.profile.role)) fail(back, new Error("forbidden"));
  const tierId = text(formData, "tier_id");
  const gradeId = text(formData, "grade_id");
  const date = text(formData, "date");
  const comment = text(formData, "comment");
  const existing = text(formData, "id");
  if (!learnerId || !tierId || !gradeId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || comment.length > 1000) {
    fail(existing ? `/exams/${existing}` : back, new Error("invalid"));
  }
  try {
    await withUser(ctx.session.userId, async (db) => {
      if (existing) {
        const updated = await db.query(
          `update quran_evaluations
           set evaluated_on = $2, grade_id = $3, comment = $4, level_tier_id = $5
           where id = $1 and learner_id = $6 and kind = 'exam' and cancelled_at is null
           returning id`,
          [existing, date, gradeId, comment || null, tierId, learnerId],
        );
        if (!updated.length) throw new Error("forbidden");
        return;
      }
      await db.query(
        `insert into quran_evaluations (
           learner_id, session_id, evaluated_on, kind, portion_mode,
           unit_denominator, unit_start, unit_end, surah_start, ayah_start, surah_end, ayah_end,
           grade_id, comment, level_tier_id
         ) values ($1, null, $2, 'exam', null, null, null, null, null, null, null, null, $3, $4, $5)`,
        [learnerId, date, gradeId, comment || null, tierId],
      );
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/exams");
  revalidatePath("/learners");
  revalidatePath(`/learners/${learnerId}`);
  revalidatePath("/sessions");
  redirect(`/learners/${learnerId}?exam=1`);
}

export async function deleteGrade(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/pedagogy", new Error("forbidden"));
  let centerId = "";
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from evaluation_grades where id = $1 returning id, establishment_id`, [id]);
      if (!removed.length) throw new Error("forbidden");
      centerId = String(removed[0].establishment_id);
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
  if (centerId) revalidateTag(pedagogyTag(centerId));
  revalidatePath("/pedagogy");
  redirect("/pedagogy?saved=1");
}

export async function deleteTier(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/pedagogy", new Error("forbidden"));
  let centerId = "";
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from level_tiers where id = $1 returning id, establishment_id`, [id]);
      if (!removed.length) throw new Error("forbidden");
      centerId = String(removed[0].establishment_id);
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
  if (centerId) revalidateTag(pedagogyTag(centerId));
  revalidatePath("/pedagogy");
  redirect("/pedagogy?levels=1");
}

export async function saveKinds(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = ctx.profile.establishmentId || text(formData, "establishment_id");
  if (!canManage(ctx.profile.role) || !establishmentId) fail("/pedagogy", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const codes = formData.getAll("kind_code").map(String);
      for (const code of codes) {
        if (!/^[a-z][a-z0-9_]*$/.test(code)) throw new Error("invalid");
        await db.query(
          `insert into evaluation_kind_settings (establishment_id, code, label_fr, label_ar, active)
           values ($1, $2, $3, $4, $5)
           on conflict (establishment_id, code) do update
           set label_fr = excluded.label_fr, label_ar = excluded.label_ar, active = excluded.active`,
          [
            establishmentId,
            code,
            text(formData, `kind_fr_${code}`) || null,
            text(formData, `kind_ar_${code}`) || null,
            formData.get(`kind_active_${code}`) === "on",
          ],
        );
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
  revalidateTag(pedagogyTag(establishmentId));
  revalidatePath("/pedagogy");
  revalidatePath("/sessions");
  redirect("/pedagogy?saved=1");
}
