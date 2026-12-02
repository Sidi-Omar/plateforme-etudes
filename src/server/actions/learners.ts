"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dateOrToday, feeOrZero, pairNames } from "@/lib/directory";
import { randomUUID } from "node:crypto";
import { withUser } from "@/lib/db/client";
import { parseAcquiredDirection, parseAcquiredHizbs } from "@/modules/quran/prior";
import { canManage, canWriteDirectory, requireProfile } from "../queries";
import { resolveTeacherCircle } from "@/lib/teacher-circle";
import { fail, isNextRedirect, paceOf, reasonOrFail, text } from "./_shared";

export async function saveLearner(formData: FormData) {
  const ctx = await requireProfile();
  const back = text(formData, "id") ? `/learners/${text(formData, "id")}/edit` : "/learners/new";
  const establishmentId = ctx.profile.establishmentId || text(formData, "establishment_id");
  if (!canWriteDirectory(ctx.profile.role) || !establishmentId) fail(back, new Error("forbidden"));
  try {
    const id = await withUser(ctx.session.userId, async (db) => {
      const kind = text(formData, "kind") === "adult" ? "adult" : "child";
      const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
      if (!names) throw new Error("invalid");
      const { fullName, fullNameAr } = names;
      const gender = text(formData, "gender") === "female" ? "female" : "male";
      const birthDate = text(formData, "birth_date");
      const phone = text(formData, "phone");
      const enrollmentDate = dateOrToday(text(formData, "enrollment_date"), ctx.today.iso);
      const status = (["active", "paused", "withdrawn"].includes(text(formData, "status"))
        ? text(formData, "status")
        : "active") as "active" | "paused" | "withdrawn";
      const leftOn = dateOrToday(text(formData, "left_on"), ctx.today.iso);
      const monthlyFee = feeOrZero(text(formData, "monthly_fee"));
      const notes = text(formData, "notes");
      const guardianNames = pairNames(text(formData, "guardian_full_name"), text(formData, "guardian_full_name_ar"));
      const guardianPhone = text(formData, "guardian_phone");
      let guardianId: string | null = text(formData, "guardian_id") || null;
      if (guardianNames) {
        const householdFee = text(formData, "household_fee");
        if (guardianId) {
          await db.query(
            `update guardians set full_name = $2, full_name_ar = $3, phone = case when $4 = '' then phone else $4 end where id = $1`,
            [guardianId, guardianNames.fullName, guardianNames.fullNameAr, guardianPhone],
          );
        } else {
          const created = await db.query<{ id: string }>(
            `insert into guardians (establishment_id, full_name, full_name_ar, phone, monthly_fee_mad)
             values ($1, $2, $3, $4, $5) returning id`,
            [
              establishmentId,
              guardianNames.fullName,
              guardianNames.fullNameAr,
              guardianPhone,
              householdFee ? feeOrZero(householdFee) : null,
            ],
          );
          guardianId = String(created[0].id);
        }
      }
      const consent = formData.get("consent") === "on";
      const consentAt = consent ? dateOrToday(text(formData, "consent_at"), enrollmentDate) : null;
      const mode = text(formData, "billing_mode") === "household" && guardianId ? "household" : "individual";
      const fee = mode === "household" ? 0 : monthlyFee;

      const existing = text(formData, "id");
      if (existing) {
        await db.query(
          `update learners set
             kind = $2, guardian_id = $3, full_name = $4, full_name_ar = $5, gender = $6,
             birth_date = $7, phone = $8, enrollment_date = $9, left_on = $10,
             status = $11, billing_mode = $12, monthly_fee_mad = $13, guardian_consent = $14,
             guardian_consent_at = $15, notes = $16, pace_denominator = $17,
             acquired_hizbs = $18, acquired_direction = $19
           where id = $1`,
          [
            existing, kind, guardianId, fullName, fullNameAr, gender, birthDate || null, phone || null,
            enrollmentDate, status === "withdrawn" ? leftOn : null,
            status, mode, fee, consent, consentAt, notes || null, paceOf(formData),
            parseAcquiredHizbs(text(formData, "acquired_hizbs")), parseAcquiredDirection(text(formData, "acquired_direction")),
          ],
        );
        return existing;
      }
      if (ctx.profile.role === "teacher") {
        // A teacher may not see a learner who is in none of his circles yet, so the id is
        // chosen here. The circle itself is optional.
        // 1.2.1a: no circle chosen and only one active circle of his own => attach the learner to it,
        // so the teacher sees him right away. Nothing is made mandatory.
        let circle = text(formData, "group_id");
        if (!circle) {
          const own = await db.query<{ id: string }>(
            `select id from groups where teacher_id = $1 and establishment_id = $2 and active order by created_at, id`,
            [ctx.session.userId, establishmentId],
          );
          circle = resolveTeacherCircle(circle, own.map((row) => String(row.id))) ?? "";
        }
        const newId = randomUUID();
        await db.query(
          `insert into learners (
             id, establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date, phone,
             enrollment_date, left_on, status, billing_mode, monthly_fee_mad,
             guardian_consent, guardian_consent_at, notes, pace_denominator, acquired_hizbs, acquired_direction
           ) values ($20,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
          [
            establishmentId, kind, guardianId, fullName, fullNameAr, gender, birthDate || null,
            phone || null, enrollmentDate,
            status === "withdrawn" ? leftOn : null, status, mode, fee, consent, consentAt, notes || null,
            paceOf(formData), parseAcquiredHizbs(text(formData, "acquired_hizbs")),
            parseAcquiredDirection(text(formData, "acquired_direction")), newId,
          ],
        );
        if (circle) {
          await db.query(
            `insert into group_members (group_id, learner_id, joined_on)
             values ($1, $2, least($3::date, current_date))`,
            [circle, newId, enrollmentDate],
          );
        }
        return newId;
      }
      const created = await db.query<{ id: string }>(
        `insert into learners (
           establishment_id, kind, guardian_id, full_name, full_name_ar, gender, birth_date, phone,
           enrollment_date, left_on, status, billing_mode, monthly_fee_mad,
           guardian_consent, guardian_consent_at, notes, pace_denominator, acquired_hizbs, acquired_direction
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
         returning id`,
        [
          establishmentId, kind, guardianId, fullName, fullNameAr, gender, birthDate || null,
          phone || null, enrollmentDate,
          status === "withdrawn" ? leftOn : null, status, mode, fee, consent, consentAt, notes || null,
          paceOf(formData), parseAcquiredHizbs(text(formData, "acquired_hizbs")),
          parseAcquiredDirection(text(formData, "acquired_direction")),
        ],
      );
      return String(created[0].id);
    });
    if (formData.has("fee_tier_id")) {
      // EX-06.3: the named fee; trigger learner_fee_from_tier copies its amount into monthly_fee_mad.
      await withUser(ctx.session.userId, (db) =>
        db.query(`update learners set fee_tier_id = $2 where id = $1`, [id, text(formData, "fee_tier_id") || null]),
      );
    }
    revalidatePath("/learners");
    redirect(`/learners/${id}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
}

export async function setLearnerStatus(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canWriteDirectory(ctx.profile.role) || !id) fail("/learners", new Error("forbidden"));
  const status = text(formData, "status");
  if (!["active", "paused", "withdrawn"].includes(status)) fail("/learners", new Error("invalid"));
  const leftOn = text(formData, "left_on");
  const reason = text(formData, "reason");
  if (status === "withdrawn" && (!/^\d{4}-\d{2}-\d{2}$/.test(leftOn) || reason.length < 2)) {
    fail("/learners", new Error(reason.length < 2 ? "reason_required" : "invalid"));
  }
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update learners
         set status = $2::public.learner_status,
             left_on = case when $2::public.learner_status = 'withdrawn' then $3::date else null end,
             status_reason = case when $2::public.learner_status = 'withdrawn' then $4 else null end,
             notes = case when $2::public.learner_status = 'withdrawn' and $4 <> '' then $4 else notes end
         where id = $1`,
        [id, status, status === "withdrawn" ? leftOn : null, reason],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/learners", error);
  }
  revalidatePath("/learners");
  redirect("/learners");
}

export async function deleteLearner(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canWriteDirectory(ctx.profile.role)) fail(`/learners/${id}`, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, (db) => db.query(`delete from learners where id = $1`, [id]));
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(`/learners/${id}`, error);
  }
  revalidatePath("/learners");
  redirect("/learners");
}

export async function saveGuardian(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/guardians", new Error("forbidden"));
  const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
  if (!names) fail("/guardians", new Error("invalid"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update guardians set full_name = $2, full_name_ar = $3, phone = $4, email = $5 where id = $1 returning id`,
        [id, names.fullName, names.fullNameAr, text(formData, "phone"), text(formData, "email") || null],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/guardians", error);
  }
  revalidatePath("/guardians");
  redirect("/guardians");
}

export async function archiveGuardian(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/guardians", new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, "/guardians");
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update guardians set active = $2, archived_reason = case when $2 then null else $3 end where id = $1`,
        [id, active, reason],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/guardians", error);
  }
  revalidatePath("/guardians");
  redirect("/guardians");
}

export async function deleteGuardian(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/guardians", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from guardians where id = $1 returning id`, [id]);
      if (!removed.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/guardians", error);
  }
  revalidatePath("/guardians");
  redirect("/guardians");
}
