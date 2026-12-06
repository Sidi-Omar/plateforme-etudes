"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { feeOrZero, pairNames } from "@/lib/directory";
import { withUser } from "@/lib/db/client";
import { parseFrequency, parseWeekdays } from "@/lib/schedule";
import { datesBetween } from "@/lib/core/rest-days";
import { centerManager, fail, isNextRedirect, text } from "./_shared";

export async function saveRevisionDelay(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  const days = Number(text(formData, "revision_delay_days"));
  try {
    if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error("invalid");
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `insert into center_config (establishment_id, revision_delay_days, updated_at)
         values ($1, $2, now())
         on conflict (establishment_id) do update
           set revision_delay_days = excluded.revision_delay_days, updated_at = now()`,
        [establishmentId, days],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function saveRestDays(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  const days = parseWeekdays(formData.getAll("rest_weekday"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `insert into center_config (establishment_id, rest_weekdays, updated_at) values ($1, $2::smallint[], now())
         on conflict (establishment_id) do update set rest_weekdays = excluded.rest_weekdays, updated_at = now()`,
        [establishmentId, `{${days.join(",")}}`],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

/**
 * A rest date, or 1.6.5 a whole period (« au » filled): one row per day, for the whole centre. The planned sessions
 * of these days are neither proposed nor to complete.
 */
export async function addRestDate(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  const onDate = text(formData, "on_date");
  const count = Number(text(formData, "days") || "1");
  try {
    if (!Number.isInteger(count) || count < 1 || count > 366) throw new Error("invalid");
    // « au » wins; otherwise the number of days from « du » (1 = that day only).
    const toDate = text(formData, "to_date") || datesBetween(onDate, "9999-12-31", count).at(-1) || onDate;
    const days = datesBetween(onDate, toDate);
    if (!days.length) throw new Error("invalid");
    const label = text(formData, "label") || null;
    await withUser(ctx.session.userId, async (db) => {
      for (const day of days) {
        await db.query(
          `insert into center_rest_dates (establishment_id, on_date, label) values ($1, $2, $3)
           on conflict (establishment_id, on_date) do update set label = excluded.label`,
          [establishmentId, day, label],
        );
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

/** One rest date, or 1.6.5 every date of a period (`ids`, comma separated). */
export async function deleteRestDate(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  const ids = (text(formData, "ids") || text(formData, "id")).split(",").filter(Boolean);
  try {
    if (!ids.length) throw new Error("invalid");
    await withUser(ctx.session.userId, (db) =>
      db.query(`delete from center_rest_dates where id = any($1::uuid[]) and establishment_id = $2`, [ids, establishmentId]),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function saveFrequencies(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  try {
    await withUser(ctx.session.userId, async (db) => {
      for (const groupId of formData.getAll("group_id").map(String)) {
        const perWeek = parseFrequency(text(formData, `freq_group_${groupId}`));
        await db.query(`delete from schedule_frequencies where group_id = $1`, [groupId]);
        await db.query(
          `insert into schedule_frequencies (establishment_id, group_id, per_week) values ($1, $2, $3)`,
          [establishmentId, groupId, perWeek],
        );
      }
      for (const teacherId of formData.getAll("teacher_id").map(String)) {
        const perWeek = parseFrequency(text(formData, `freq_teacher_${teacherId}`));
        await db.query(`delete from schedule_frequencies where teacher_id = $1 and establishment_id = $2`, [teacherId, establishmentId]);
        await db.query(
          `insert into schedule_frequencies (establishment_id, teacher_id, per_week) values ($1, $2, $3)`,
          [establishmentId, teacherId, perWeek],
        );
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function saveFeeTiers(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  try {
    await withUser(ctx.session.userId, async (db) => {
      for (const id of formData.getAll("fee_id").map(String)) {
        const named = pairNames(text(formData, `fee_fr_${id}`), text(formData, `fee_ar_${id}`));
        if (!named) throw new Error("invalid");
        await db.query(
          `update fee_tiers set label_fr = $3, label_ar = $4, amount_mad = $5 where id = $1 and establishment_id = $2`,
          [id, establishmentId, named.fullName, named.fullNameAr, feeOrZero(text(formData, `fee_amount_${id}`))],
        );
      }
      const newFr = text(formData, "new_fee_fr");
      const newAr = text(formData, "new_fee_ar");
      if (newFr || newAr) {
        await db.query(
          `insert into fee_tiers (establishment_id, label_fr, label_ar, amount_mad, sort_order)
           values ($1, $2, $3, $4, (select coalesce(max(sort_order), 0) + 1 from fee_tiers where establishment_id = $1))`,
          [establishmentId, newFr || newAr, newAr || null, feeOrZero(text(formData, "new_fee_amount"))],
        );
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function deleteFeeTier(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(`delete from fee_tiers where id = $1 and establishment_id = $2`, [text(formData, "id"), establishmentId]),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}
