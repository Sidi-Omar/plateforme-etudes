"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { pairNames } from "@/lib/directory";
import { withUser } from "@/lib/db/client";
import { sessionDateAllowed } from "@/lib/session-date";
import { slotsFromFields } from "@/lib/schedule";
import { canWriteDirectory, requireProfile } from "../queries";
import { fail, isNextRedirect, text } from "./_shared";

export async function saveGroup(formData: FormData) {
  const ctx = await requireProfile();
  const existing = text(formData, "id");
  const back = existing ? `/groups/${existing}` : "/groups/new";
  const establishmentId = ctx.profile.establishmentId || text(formData, "establishment_id");
  if (!canWriteDirectory(ctx.profile.role) || !establishmentId) fail(back, new Error("forbidden"));
  try {
    const id = await withUser(ctx.session.userId, async (db) => {
      const named = pairNames(text(formData, "name"), text(formData, "name_ar"));
      if (!named) throw new Error("invalid");
      const name = named.fullName;
      const nameAr = named.fullNameAr;
      const restriction = ["male", "female", "mixed"].includes(text(formData, "gender_restriction"))
        ? text(formData, "gender_restriction")
        : "mixed";
      const teacherId = ctx.profile.role === "teacher" ? ctx.session.userId : text(formData, "teacher_id") || null;
      const slots = slotsFrom(formData);
      let groupId = existing;
      if (existing) {
        await db.query(
          `update groups set name = $2, name_ar = $3, level = $4, teacher_id = $5, gender_restriction = $6 where id = $1`,
          [existing, name, nameAr || null, text(formData, "level") || null, teacherId, restriction],
        );
      } else {
        const created = await db.query<{ id: string }>(
          `insert into groups (establishment_id, name, name_ar, level, teacher_id, gender_restriction)
           values ($1, $2, $3, $4, $5, $6) returning id`,
          [establishmentId, name, nameAr || null, text(formData, "level") || null, teacherId, restriction],
        );
        groupId = String(created[0].id);
      }
      await db.query(`delete from group_slots where group_id = $1`, [groupId]);
      for (const slot of slots) {
        await db.query(
          `insert into group_slots (group_id, weekday, start_time, end_time) values ($1, $2, $3, $4)`,
          [groupId, slot.weekday, slot.start, slot.end],
        );
      }
      return groupId;
    });
    revalidatePath("/groups");
    redirect(`/groups/${id}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
}

export async function includeLearnerOnDate(formData: FormData) {
  const ctx = await requireProfile();
  const groupId = text(formData, "group_id");
  const learnerId = text(formData, "learner_id");
  const date = text(formData, "date");
  const back = `/sessions?group=${groupId}&date=${date}`;
  if (!sessionDateAllowed(date, ctx.today.iso)) fail(back, new Error("invalid"));
  if (!["teacher", "center_admin", "super_admin"].includes(ctx.profile.role)) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      if (ctx.profile.role === "teacher") {
        const owned = await db.query(`select 1 as ok from groups where id = $1 and teacher_id = $2`, [groupId, ctx.session.userId]);
        if (!owned.length) throw new Error("forbidden");
      }
      const updated = await db.query(
        `update group_members set joined_on = $3::date
         where group_id = $1 and learner_id = $2 and left_on is null and joined_on > $3::date
         returning id`,
        [groupId, learnerId, date],
      );
      if (!updated.length) throw new Error("invalid");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  redirect(back);
}

export async function addMember(formData: FormData) {
  const groupId = text(formData, "group_id");
  const learnerId = text(formData, "learner_id");
  const ctx = await requireProfile();
  if (!canWriteDirectory(ctx.profile.role)) fail(`/groups/${groupId}`, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const active = await db.query<{ group_id: string }>(
        `select group_id from group_members where learner_id = $1 and left_on is null`,
        [learnerId],
      );
      if (active.some((row) => String(row.group_id) === groupId)) return;
      if (active.length) {
        await db.query(
          `update group_members set left_on = current_date where learner_id = $1 and left_on is null`,
          [learnerId],
        );
      }
      await db.query(
        `insert into group_members (group_id, learner_id, joined_on) values ($1, $2, current_date)`,
        [groupId, learnerId],
      );
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(`/groups/${groupId}`, error);
  }
  revalidatePath(`/groups/${groupId}`);
  redirect(`/groups/${groupId}`);
}

export async function removeMember(formData: FormData) {
  const ctx = await requireProfile();
  const groupId = text(formData, "group_id");
  const learnerId = text(formData, "learner_id");
  if (!canWriteDirectory(ctx.profile.role)) fail(`/groups/${groupId}`, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update group_members set left_on = current_date
         where group_id = $1 and learner_id = $2 and left_on is null`,
        [groupId, learnerId],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(`/groups/${groupId}`, error);
  }
  revalidatePath(`/groups/${groupId}`);
  redirect(`/groups/${groupId}`);
}

export async function setGroupActive(formData: FormData) {
  const ctx = await requireProfile();
  if (!canWriteDirectory(ctx.profile.role)) fail("/groups", new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = text(formData, "reason");
  if (!active && reason.length < 2) fail("/groups", new Error("reason_required"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update groups set active = $2, archived_reason = case when $2 then null else $3 end where id = $1`,
        [text(formData, "id"), active, reason],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/groups", error);
  }
  revalidatePath("/groups");
  redirect("/groups");
}

function slotsFrom(formData: FormData) {
  return slotsFromFields(
    formData.getAll("weekday").map(String),
    formData.getAll("start_time").map(String),
    formData.getAll("end_time").map(String),
  );
}

export async function deleteGroup(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canWriteDirectory(ctx.profile.role) || !id) fail("/groups", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from groups where id = $1 returning id`, [id]);
      if (!removed.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/groups", error);
  }
  revalidatePath("/groups");
  redirect("/groups");
}
