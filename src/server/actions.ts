"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { signDemoCookie } from "@/lib/auth/demo-cookie";
import { DEMO_COOKIE, LOCALE_COOKIE } from "@/lib/cookies";
import { normalizeReceiptPrefix } from "@/lib/brand";
import { createSupabaseServer } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/passwords";
import { allocateAmount } from "@/lib/core/billing";
import { dateOrToday, feeOrZero, pairNames } from "@/lib/directory";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { withOwner, withSuperuser, withUser, type Db } from "@/lib/db/client";
import { prepareLogo } from "@/lib/logo";
import { isDemoMode } from "@/lib/mode";
import { parsePace, portionFromParts, type Pace } from "@/modules/quran/evaluation";
import { isRevisionPortion } from "@/modules/quran/revision";
import { sessionDateAllowed } from "@/lib/session-date";
import { parseFrequency, parseWeekdays } from "@/lib/schedule";
import { dbError } from "./errors";
import { createConfirmedLogin, deleteLogin, inviteLogin, provisionLogin, rememberPassword, requestPasswordResetEmail, resetLoginPassword, updateLoginEmail } from "./provision";
import { alignAllCenterBuckets, ensureCenterBucketOnHost, removeCenterLogoFiles, uploadCenterLogo } from "./center-storage";
import { LOGO_VERSION_COOKIE, logoFileName, removeDemoLogo, writeDemoLogo } from "./logo";
import { canManage, canWriteDirectory, fetchEstablishment, fetchProfile, requireProfile, unpaidLines } from "./queries";
import { resolveTeacherCircle } from "@/lib/teacher-circle";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function fail(path: string, error: unknown): never {
  const code = error instanceof Error && !error.message.includes(" ") ? dbError(error) : dbError(error);
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${code}`);
}

export async function login(formData: FormData) {
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  try {
    if (isDemoMode()) {
      const rows = await withSuperuser((db) =>
        db.query<{ id: string; encrypted_password: string }>(
          `select id, encrypted_password from auth.users where lower(email) = $1`,
          [email],
        ),
      );
      const user = rows[0];
      if (!user || !verifyPassword(password, String(user.encrypted_password))) redirect("/login?error=credentials");
      const profile = await withUser(String(user.id), (db) => fetchProfile(db, String(user.id)));
      if (!profile?.active) redirect("/login?error=inactive");
      if (profile.establishmentId) {
        const center = await withUser(String(user.id), (db) => fetchEstablishment(db, profile.establishmentId as string));
        if (!center?.active) redirect("/login?error=inactive");
      }
      const jar = await cookies();
      jar.set(DEMO_COOKIE, await signDemoCookie(String(user.id)), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
      });
      redirect("/");
    }
    const supabase = await createSupabaseServer();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) redirect("/login?error=credentials");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/login", error);
  }
  redirect("/");
}

export async function requestPasswordReset(formData: FormData) {
  if (isDemoMode()) redirect("/login");
  try {
    await requestPasswordResetEmail(text(formData, "email"));
  } catch (error) {
    if (isNextRedirect(error)) throw error;
  }
  redirect("/login?sent=1");
}

export async function updateOwnPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8 || password !== String(formData.get("confirm") ?? "")) fail("/auth/password", new Error("invalid"));
  try {
    const supabase = await createSupabaseServer();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error("auth_failed");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/auth/password", error);
  }
  redirect("/");
}

export async function bootstrapSuperAdmin(formData: FormData) {
  if (isDemoMode()) redirect("/login");
  const email = text(formData, "email").toLowerCase();
  const name = text(formData, "full_name");
  if (!email.includes("@") || name.length < 2) fail("/setup", new Error("invalid"));
  const existing = await withOwner((db) => db.query(`select id from profiles where role = 'super_admin' limit 1`));
  if (existing.length) redirect("/login");
  let userId = "";
  try {
    userId = await inviteLogin(email);
    const inserted = await withOwner((db) =>
      db.query(
        `insert into profiles (id, role, full_name, full_name_ar)
         select $1::uuid, 'super_admin', $2, $3
         where not exists (select 1 from profiles where role = 'super_admin')
         returning id`,
        [userId, name, text(formData, "full_name_ar") || null],
      ),
    );
    if (!inserted.length) throw new Error("forbidden");
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/setup", error);
  }
  redirect("/login?sent=1");
}

export async function acceptHomeLink(formData: FormData) {
  const token = text(formData, "token");
  if (!/^[0-9a-f]{64}$/.test(token)) redirect("/");
  const rows = await withOwner((db) =>
    db.query<{ accept_home_link: string }>(`select public.accept_home_link($1) as accept_home_link`, [token]),
  );
  const status = rows[0]?.accept_home_link ?? "invalid";
  if (status !== "ok") redirect(`/r/${token}?error=${status}`);
  redirect(`/r/${token}`);
}

export async function logout() {
  if (isDemoMode()) {
    const jar = await cookies();
    jar.delete(DEMO_COOKIE);
  } else {
    const supabase = await createSupabaseServer();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function setLocale(formData: FormData) {
  const locale = text(formData, "locale") === "fr" ? "fr" : "ar";
  const next = text(formData, "next");
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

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
             birth_date = $7, phone = $8, starting_level = $9, enrollment_date = $10, left_on = $11,
             status = $12, billing_mode = $13, monthly_fee_mad = $14, guardian_consent = $15,
             guardian_consent_at = $16, notes = $17, pace_denominator = $18
           where id = $1`,
          [
            existing, kind, guardianId, fullName, fullNameAr, gender, birthDate || null, phone || null,
            text(formData, "starting_level") || null, enrollmentDate, status === "withdrawn" ? leftOn : null,
            status, mode, fee, consent, consentAt, notes || null, paceOf(formData),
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
             starting_level, enrollment_date, left_on, status, billing_mode, monthly_fee_mad,
             guardian_consent, guardian_consent_at, notes, pace_denominator
           ) values ($19,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            establishmentId, kind, guardianId, fullName, fullNameAr, gender, birthDate || null,
            phone || null, text(formData, "starting_level") || null, enrollmentDate,
            status === "withdrawn" ? leftOn : null, status, mode, fee, consent, consentAt, notes || null,
            paceOf(formData), newId,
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
           starting_level, enrollment_date, left_on, status, billing_mode, monthly_fee_mad,
           guardian_consent, guardian_consent_at, notes, pace_denominator
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         returning id`,
        [
          establishmentId, kind, guardianId, fullName, fullNameAr, gender, birthDate || null,
          phone || null, text(formData, "starting_level") || null, enrollmentDate,
          status === "withdrawn" ? leftOn : null, status, mode, fee, consent, consentAt, notes || null,
          paceOf(formData),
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

export async function saveTeacher(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = ctx.profile.establishmentId || text(formData, "establishment_id");
  if (!canManage(ctx.profile.role) || !establishmentId) fail("/teachers", new Error("forbidden"));
  const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
  if (!names) fail("/teachers", new Error("invalid"));
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const phone = text(formData, "phone") || null;
  const duty = text(formData, "duty") || null;
  const wantsLogin = email.includes("@") && (isDemoMode() ? password.length >= 1 : true);
  let userId = "";
  try {
    if (!wantsLogin) {
      await withUser(ctx.session.userId, (db) =>
        db.query(
          `insert into center_staff (establishment_id, full_name, full_name_ar, phone, email, duty)
           values ($1, $2, $3, $4, $5, $6)`,
          [establishmentId, names.fullName, names.fullNameAr, phone, email.includes("@") ? email : null, duty],
        ),
      );
    } else {
      userId = await provisionLogin(email, password, 1);
      await withUser(ctx.session.userId, (db) =>
        db.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone, duty)
         values ($1, $2, 'teacher', $3, $4, $5, $6)`,
          [userId, establishmentId, names.fullName, names.fullNameAr, phone, duty],
        ),
      );
    }
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/teachers", error);
  }
  revalidatePath("/teachers");
  redirect("/teachers");
}

export async function openPortalAccess(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/learners/${learnerId}`;
  if (!canManage(ctx.profile.role) || !learnerId) fail(back, new Error("forbidden"));
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email.includes("@") || (isDemoMode() && password.length < 8)) fail(back, new Error("invalid"));
  let userId = "";
  try {
    const current = await withUser(ctx.session.userId, (db) =>
      db.query(
        `select l.kind::text as kind, l.establishment_id, l.profile_id as learner_profile,
                l.full_name, l.full_name_ar, l.phone,
                g.id as guardian_id, g.profile_id as guardian_profile,
                g.full_name as guardian_name, g.full_name_ar as guardian_name_ar, g.phone as guardian_phone
         from learners l
         left join guardians g on g.id = l.guardian_id
         where l.id = $1`,
        [learnerId],
      ),
    );
    const row = current[0];
    if (!row) throw new Error("invalid");
    const kind = String(row.kind);
    if (kind === "child") {
      if (!row.guardian_id) throw new Error("guardian_required");
      if (row.guardian_profile) throw new Error("already_open");
    } else if (kind !== "adult") {
      throw new Error("invalid");
    } else if (row.learner_profile) {
      throw new Error("already_open");
    }
    userId = await provisionLogin(email, password);
    const adult = kind === "adult";
    await withUser(ctx.session.userId, async (db) => {
      await db.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
         values ($1, $2, $3::public.user_role, $4, $5, $6)`,
        [
          userId,
          row.establishment_id,
          adult ? "learner" : "guardian",
          adult ? row.full_name : row.guardian_name,
          (adult ? row.full_name_ar : row.guardian_name_ar) || null,
          (adult ? row.phone : row.guardian_phone) || null,
        ],
      );
      if (adult) {
        await db.query(`update learners set profile_id = $1 where id = $2`, [userId, learnerId]);
      } else {
        await db.query(`update guardians set profile_id = $1, email = $2 where id = $3`, [
          userId,
          email,
          row.guardian_id,
        ]);
      }
    });
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}?access=1`);
}

export async function setTeacherActive(formData: FormData) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) fail("/teachers", new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = text(formData, "reason");
  if (!active && reason.length < 2) fail("/teachers", new Error("reason_required"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update profiles
         set active = $2,
             status_reason = case when $2 then null else $3 end,
             status_by = $4,
             status_at = now()
         where id = $1 and role = 'teacher'`,
        [text(formData, "id"), active, reason, ctx.session.userId],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/teachers", error);
  }
  revalidatePath("/teachers");
  redirect("/teachers");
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

export async function savePayment(formData: FormData) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) fail("/payments/new", new Error("forbidden"));
  try {
    const scope = text(formData, "scope");
    const target = text(formData, "target");
    const amount = Number(text(formData, "amount"));
    const method = text(formData, "method") === "transfer" ? "transfer" : "cash";
    const paidOn = text(formData, "paid_on") || ctx.today.iso;
    const selected = new Set(formData.getAll("month").map(String));
    const id = await withUser(ctx.session.userId, async (db) => {
      const lines = (await unpaidLines(db, ctx.today.iso)).filter((line) => {
        const key = `${line.year}-${line.month}`;
        if (!selected.has(key)) return false;
        return scope === "household" ? line.guardianId === target : line.learnerId === target;
      });
      const allocations = allocateAmount(amount, lines);
      const payer = text(formData, "payer_name");
      const establishmentId = lines[0]?.establishmentId || ctx.profile.establishmentId;
      if (payer.length < 2 || !establishmentId) throw new Error("invalid");
      const created = await db.query<{ id: string }>(
        `insert into payments (
           establishment_id, receipt_number, amount_mad, method, paid_on, payer_name,
           guardian_id, learner_id, notes, recorded_by
         ) values ($1,'',$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [
          establishmentId,
          amount,
          method,
          paidOn,
          payer,
          scope === "household" ? target : null,
          scope === "individual" ? target : null,
          text(formData, "notes") || null,
          ctx.session.userId,
        ],
      );
      const paymentId = String(created[0].id);
      for (const allocation of allocations) {
        await db.query(
          `insert into payment_allocations (
             payment_id, learner_id, guardian_id, period_year, period_month, amount_mad
           ) values ($1,$2,$3,$4,$5,$6)`,
          [
            paymentId,
            scope === "individual" ? target : null,
            scope === "household" ? target : null,
            allocation.year,
            allocation.month,
            allocation.amountMad,
          ],
        );
      }
      return paymentId;
    });
    revalidatePath("/payments");
    redirect(`/payments/${id}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/payments/new", error);
  }
}

export async function saveEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin") fail("/establishments", new Error("forbidden"));
  let userId = "";
  let createdId = "";
  try {
    const adminPassword = String(formData.get("admin_password") ?? "");
    userId = await createConfirmedLogin(text(formData, "admin_email"), adminPassword);
    await withUser(ctx.session.userId, async (db) => {
      const created = await db.query<{ id: string }>(
        `insert into establishments (name, name_ar, city) values ($1, $2, $3) returning id`,
        [text(formData, "name"), text(formData, "name_ar") || null, text(formData, "city") || null],
      );
      createdId = String(created[0].id);
      await db.query(
        `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
         values ($1, $2, 'center_admin', $3, $4, $5)`,
        [
          userId,
          created[0].id,
          text(formData, "admin_name"),
          text(formData, "admin_name_ar") || null,
          text(formData, "admin_phone") || null,
        ],
      );
    });
    await rememberPassword(userId, text(formData, "admin_email"), adminPassword).catch(() => undefined);
    if (!isDemoMode() && createdId) await ensureCenterBucketOnHost(createdId).catch(() => undefined);
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments?created=1");
}

export async function saveRiwayah(formData: FormData) {
  const ctx = await requireProfile();
  const reading = text(formData, "riwayah") === "hafs" ? "hafs" : "warsh";
  const id = text(formData, "establishment_id") || ctx.profile.establishmentId || "";
  const next = text(formData, "next");
  const back = next.startsWith("/") && !next.startsWith("//") ? next : "/more";
  if (ctx.profile.role === "teacher" || !id) fail(back, new Error("forbidden"));
  if (ctx.profile.role === "center_admin" && id !== ctx.profile.establishmentId) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(`update establishments set riwayah = $2 where id = $1`, [id, reading]),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function alignCenterLogos() {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin" || isDemoMode()) fail("/settings", new Error("forbidden"));
  try {
    await alignAllCenterBuckets();
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/settings", error);
  }
  redirect("/settings?buckets=1");
}

export async function savePlatformSettings(formData: FormData) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin") fail("/settings", new Error("forbidden"));
  const nameFr = text(formData, "name_fr");
  const nameAr = text(formData, "name_ar");
  const receiptPrefix = normalizeReceiptPrefix(text(formData, "receipt_prefix"));
  if (!nameFr || !nameAr || nameFr.length > 80 || nameAr.length > 80 || !receiptPrefix) {
    fail("/settings", new Error("invalid"));
  }
  try {
    const updated = await withUser(ctx.session.userId, (db) =>
      db.query(
        `update platform_settings
         set name_fr = $1, name_ar = $2, receipt_prefix = $3,
             controller_name = $4, cndp_number = $5, updated_at = now()
         where id
         returning id`,
        [nameFr, nameAr, receiptPrefix, text(formData, "controller_name") || null, text(formData, "cndp_number") || null],
      ),
    );
    if (!updated.length) throw new Error("forbidden");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/settings", error);
  }
  revalidatePath("/", "layout");
  redirect("/settings?saved=1");
}

function paceOf(formData: FormData, key = "pace_denominator"): Pace {
  return parsePace(text(formData, key));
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
  const back = intent === "attendance" || intent === "recite" ? sheet : hizbBack ? `${advance}&hizb=${hizbBack}` : advance;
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
             on conflict (session_id, learner_id) do update set status = excluded.status`,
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
  if (intent === "attendance") redirect(`${sheet}&saved=1`);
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

function slotsFrom(formData: FormData) {
  const weekdays = formData.getAll("weekday").map(String);
  const starts = formData.getAll("start_time").map(String);
  const ends = formData.getAll("end_time").map(String);
  const slots: { weekday: number; start: string; end: string }[] = [];
  for (let index = 0; index < weekdays.length; index += 1) {
    const weekday = Number(weekdays[index]);
    const start = starts[index];
    const end = ends[index];
    if (!start || !end) continue;
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || end <= start) throw new Error("invalid");
    slots.push({ weekday, start, end });
  }
  return slots;
}

function numberOrNull(formData: FormData, key: string) {
  const value = text(formData, key);
  if (!value) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function isNextRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

function homeToken() {
  const token = randomBytes(32).toString("hex");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

async function mintHomeLink(userId: string, learnerId: string) {
  const { token, hash } = homeToken();
  await withUser(userId, async (db) => {
    const rows = await db.query<{ establishment_id: string; enabled: boolean }>(
      `select l.establishment_id, coalesce(s.home_revisions_enabled, true) as enabled
       from learners l
       left join level_settings s on s.establishment_id = l.establishment_id
       where l.id = $1`,
      [learnerId],
    );
    const row = rows[0];
    if (!row) throw new Error("forbidden");
    if (row.enabled === false) throw new Error("home_off");
    const saved = await db.query(
      `insert into home_revision_links (learner_id, establishment_id, token_hash, active)
       values ($1, $2, $3, true)
       on conflict (learner_id) do update
         set token_hash = excluded.token_hash, active = true, rotated_at = now()
       returning learner_id`,
      [learnerId, row.establishment_id, hash],
    );
    if (!saved.length) throw new Error("forbidden");
  });
  return token;
}

export async function saveHomeLink(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/learners/${learnerId}`;
  if (!canManage(ctx.profile.role) || !learnerId) fail(back, new Error("forbidden"));
  try {
    const token = await mintHomeLink(ctx.session.userId, learnerId);
    revalidatePath(back);
    redirect(`${back}?token=${token}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
}

export async function renewHomeLink(formData: FormData) {
  return saveHomeLink(formData);
}

export async function revokeHomeLink(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/learners/${learnerId}`;
  if (!canManage(ctx.profile.role) || !learnerId) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update home_revision_links set active = false where learner_id = $1 returning learner_id`,
        [learnerId],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}?link=1`);
}

export async function reviewHomeRevision(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const groupId = text(formData, "group_id");
  const date = text(formData, "date");
  const rawDecision = text(formData, "decision");
  const decision = rawDecision === "correct" ? "corrected" : rawDecision === "reject" ? "rejected" : "confirmed";
  const back = `/sessions?group=${groupId}&date=${date}`;
  if (!id) fail(back, new Error("invalid"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      if (decision === "confirmed" || decision === "rejected") {
        const updated = await db.query(
          `update quran_evaluations
           set home_status = $2
           where id = $1 and declared_at_home and home_status = 'pending'
           returning id`,
          [id, decision],
        );
        if (!updated.length) throw new Error("forbidden");
        return;
      }
      const current = await db.query<{ validates: boolean; establishment_id: string }>(
        `select g.validates, e.establishment_id
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.id = $1 and e.declared_at_home and e.home_status = 'pending'`,
        [id],
      );
      const row = current[0];
      if (!row) throw new Error("forbidden");
      const nextValue = row.validates ? 1 : 4;
      const updated = await db.query(
        `update quran_evaluations e
         set home_status = 'corrected',
             grade_id = (
               select g.id from evaluation_grades g
               where g.establishment_id = e.establishment_id and g.value = $2
               order by g.sort_order
               limit 1
             )
         where e.id = $1 and e.declared_at_home and e.home_status = 'pending'
         returning e.id`,
        [id, nextValue],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  revalidatePath("/follow");
  redirect(`${back}&home=1`);
}

export async function declareHomeRevision(formData: FormData) {
  const token = text(formData, "token");
  if (!/^[0-9a-f]{64}$/.test(token)) redirect("/login");
  const back = `/r/${token}`;
  const onDate = text(formData, "on_date");
  const hizbFrom = Number(text(formData, "hizb_from"));
  const hizbTo = Number(text(formData, "hizb_to"));
  const known: number[] = [];
  if (Number.isInteger(hizbFrom) && Number.isInteger(hizbTo) && hizbFrom >= 1 && hizbTo <= 60 && hizbFrom <= hizbTo) {
    for (let hizb = hizbFrom; hizb <= hizbTo; hizb += 1) {
      if (formData.get(`mark_${hizb}`) !== "review") known.push(hizb);
    }
  }
  try {
    const rows = await withOwner((db) =>
      db.query<{ status: string }>(
        `select public.declare_home_revision($1, $2::date, $3, $4, $5::int[]) as status`,
        [token, onDate, hizbFrom, hizbTo, known],
      ),
    );
    const status = rows[0]?.status ?? "invalid";
    if (status !== "ok") redirect(`${back}?error=${status}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirect(`${back}?error=invalid`);
  }
  redirect(`${back}?sent=1`);
}

function reasonOrFail(formData: FormData, back: string) {
  const reason = text(formData, "reason");
  if (reason.length < 2) fail(back, new Error("reason_required"));
  return reason;
}

export async function updatePayment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = `/payments/${id}/edit`;
  if (!canManage(ctx.profile.role) || !id) fail("/payments", new Error("forbidden"));
  const amount = Number(text(formData, "amount"));
  const method = text(formData, "method") === "transfer" ? "transfer" : "cash";
  const paidOn = text(formData, "paid_on");
  const payer = text(formData, "payer_name");
  if (!Number.isFinite(amount) || amount <= 0 || payer.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
    fail(back, new Error("invalid"));
  }
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update payments
         set amount_mad = $2, method = $3::public.payment_method, paid_on = $4::date, payer_name = $5, notes = $6
         where id = $1 and cancelled_at is null
         returning id`,
        [id, amount, method, paidOn, payer, text(formData, "notes") || null],
      );
      if (!updated.length) throw new Error("forbidden");
      const ids = formData.getAll("allocation_id").map(String);
      for (const allocationId of ids) {
        const year = Number(text(formData, `year_${allocationId}`));
        const month = Number(text(formData, `month_${allocationId}`));
        const part = Number(text(formData, `amount_${allocationId}`));
        if (!Number.isInteger(year) || month < 1 || month > 12 || !Number.isFinite(part) || part <= 0) throw new Error("invalid");
        await db.query(
          `update payment_allocations
           set period_year = $2, period_month = $3, amount_mad = $4
           where id = $1 and payment_id = $5`,
          [allocationId, year, month, part, id],
        );
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/payments");
  redirect(`/payments/${id}`);
}

export async function cancelPayment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = `/payments/${id}`;
  if (!canManage(ctx.profile.role) || !id) fail("/payments", new Error("forbidden"));
  const reason = reasonOrFail(formData, back);
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update payments set cancelled_at = now(), cancel_reason = $2 where id = $1 and cancelled_at is null returning id`,
        [id, reason],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/payments");
  redirect(back);
}

export async function restorePayment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/payments", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(`update payments set cancelled_at = null where id = $1 and cancelled_at is not null`, [id]),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(`/payments/${id}`, error);
  }
  revalidatePath("/payments");
  redirect(`/payments/${id}`);
}

export async function updateEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  const names = pairNames(text(formData, "name"), text(formData, "name_ar"));
  if (!names) fail("/establishments", new Error("invalid"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update establishments
         set name = $2, name_ar = $3, city = $4, phone = $5, email = $6, motto = $7
         where id = $1`,
        [
          id,
          names.fullName,
          names.fullNameAr,
          text(formData, "city") || null,
          text(formData, "phone") || null,
          text(formData, "email") || null,
          text(formData, "motto") || null,
        ],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function archiveEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, "/establishments");
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `update establishments
         set active = $2, archived_reason = case when $2 then null else $3 end
         where id = $1`,
        [id, active, reason],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

/**
 * Super-admin deletes a centre in two steps, both confirmed by typing the centre name:
 * an active centre is archived (reversible, nothing is lost); an archived centre is deleted
 * for good with all its data (ON DELETE CASCADE), its staff and portal logins and its logo.
 */
export async function deleteEstablishment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  try {
    const rows = await withUser(ctx.session.userId, (db) =>
      db.query<{ name: string; active: boolean }>(`select name, active from establishments where id = $1`, [id]),
    );
    if (!rows.length) throw new Error("forbidden");
    if (text(formData, "confirm_name") !== String(rows[0].name).trim()) throw new Error("confirm_name");
    if (rows[0].active) {
      await withUser(ctx.session.userId, (db) =>
        db.query(`update establishments set active = false, archived_reason = $2 where id = $1`, [id, "Suppression demandée"]),
      );
    } else {
      const logins = await withOwner((db) =>
        db.query<{ id: string }>(`select id from profiles where establishment_id = $1 and role <> 'super_admin'`, [id]),
      );
      // One statement: on failure nothing is deleted. Today the audit triggers write rows for the
      // centre being deleted, so Postgres refuses it; a later migration must let the audit skip it.
      await withOwner((db) => db.query(`delete from establishments where id = $1`, [id])).catch(() => {
        throw new Error("hard_delete_blocked");
      });
      for (const login of logins) await deleteLogin(String(login.id)).catch(() => undefined);
      if (isDemoMode()) await removeDemoLogo(id).catch(() => undefined);
      else await removeCenterLogoFiles(id).catch(() => undefined);
    }
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function saveDirector(formData: FormData) {
  const ctx = await requireProfile();
  const establishmentId = text(formData, "establishment_id");
  if (ctx.profile.role !== "super_admin" || !establishmentId) fail("/establishments", new Error("forbidden"));
  const existing = text(formData, "id");
  let userId = "";
  try {
    if (existing) {
      const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
      if (!names) throw new Error("invalid");
      await withUser(ctx.session.userId, (db) =>
        db.query(
          `update profiles set full_name = $2, full_name_ar = $3, phone = $4
           where id = $1 and role = 'center_admin' and establishment_id = $5`,
          [existing, names.fullName, names.fullNameAr, text(formData, "phone") || null, establishmentId],
        ),
      );
      const email = text(formData, "email");
      if (email) await updateLoginEmail(existing, email);
    } else {
      const password = String(formData.get("password") ?? "");
      userId = await createConfirmedLogin(text(formData, "email"), password);
      await withUser(ctx.session.userId, (db) =>
        db.query(
          `insert into profiles (id, establishment_id, role, full_name, full_name_ar, phone)
           values ($1, $2, 'center_admin', $3, $4, $5)`,
          [userId, establishmentId, text(formData, "full_name"), text(formData, "full_name_ar") || null, text(formData, "phone") || null],
        ),
      );
      await rememberPassword(userId, text(formData, "email"), password).catch(() => undefined);
    }
  } catch (error) {
    if (userId) await deleteLogin(userId).catch(() => undefined);
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function setDirectorActive(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (ctx.profile.role !== "super_admin" || !id) fail("/establishments", new Error("forbidden"));
  if (id === ctx.session.userId) fail("/establishments", new Error("self_deactivate"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, "/establishments");
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update profiles
         set active = $2,
             status_reason = case when $2 then null else $3 end,
             status_by = $4,
             status_at = now()
         where id = $1 and role = 'center_admin'
         returning id`,
        [id, active, reason, ctx.session.userId],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/establishments", error);
  }
  revalidatePath("/establishments");
  redirect("/establishments");
}

export async function updateTeacher(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = `/teachers/${id}`;
  if (!canManage(ctx.profile.role) || !id) fail("/teachers", new Error("forbidden"));
  const names = pairNames(text(formData, "full_name"), text(formData, "full_name_ar"));
  if (!names) fail(back, new Error("invalid"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update profiles set full_name = $2, full_name_ar = $3, phone = $4 where id = $1 and role = 'teacher' returning id`,
        [id, names.fullName, names.fullNameAr, text(formData, "phone") || null],
      );
      if (!updated.length) throw new Error("forbidden");
    });
    const email = text(formData, "email");
    if (email) await updateLoginEmail(id, email);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/teachers");
  redirect("/teachers");
}

export async function resetAccountPassword(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = text(formData, "next") || "/teachers";
  if (!canManage(ctx.profile.role) || !id) fail(back, new Error("forbidden"));
  const password = String(formData.get("password") ?? "");
  if (isDemoMode() && password.length < 1) fail(back, new Error("invalid"));
  try {
    const rows = await withUser(ctx.session.userId, (db) =>
      db.query<{ role: string }>(`select role::text as role from profiles where id = $1`, [id]),
    );
    const role = rows[0]?.role;
    const allowed =
      role === "teacher" ||
      role === "guardian" ||
      role === "learner" ||
      (role === "center_admin" && ctx.profile.role === "super_admin");
    if (!allowed) throw new Error("forbidden");
    await resetLoginPassword(id, password);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}${back.includes("?") ? "&" : "?"}password=1`);
}

export async function setPortalActive(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const profileId = text(formData, "profile_id");
  const back = `/learners/${learnerId}`;
  if (!canManage(ctx.profile.role) || !learnerId || !profileId) fail(back, new Error("forbidden"));
  const active = text(formData, "active") === "true";
  const reason = active ? "" : reasonOrFail(formData, back);
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update profiles
         set active = $2,
             status_reason = case when $2 then null else $3 end,
             status_by = $4,
             status_at = now()
         where id = $1 and role in ('guardian', 'learner')
         returning id`,
        [profileId, active, reason, ctx.session.userId],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath(back);
  redirect(`${back}?access=1`);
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
  const back = learnerId ? `/learners/${learnerId}` : "/exams";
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

export async function deleteGrade(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/pedagogy", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from evaluation_grades where id = $1 returning id`, [id]);
      if (!removed.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
  revalidatePath("/pedagogy");
  redirect("/pedagogy?saved=1");
}

export async function deleteTier(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/pedagogy", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const removed = await db.query(`delete from level_tiers where id = $1 returning id`, [id]);
      if (!removed.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/pedagogy", error);
  }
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
  revalidatePath("/pedagogy");
  revalidatePath("/sessions");
  redirect("/pedagogy?saved=1");
}

const CENTER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function logoBack(role: string, id: string) {
  return role === "super_admin" ? `/establishments?center=${id}&tab=fiche` : "/center";
}

async function logoEditor(establishmentId: string) {
  const ctx = await requireProfile();
  if (!CENTER_ID.test(establishmentId)) fail(ctx.profile.role === "center_admin" ? "/center" : "/establishments", new Error("forbidden"));
  if (ctx.profile.role === "center_admin") {
    if (establishmentId !== ctx.profile.establishmentId) fail("/center", new Error("forbidden"));
    return { ctx, back: "/center" };
  }
  if (ctx.profile.role !== "super_admin") fail("/", new Error("forbidden"));
  return { ctx, back: logoBack(ctx.profile.role, establishmentId) };
}

async function writeLogoRow(userId: string, establishmentId: string, filename: "logo.png" | "logo.svg" | null) {
  const rows = await withUser(userId, async (db) => {
    if (isDemoMode()) {
      if (filename) {
        await db.query(
          `delete from storage.objects where bucket_id = $1 and name like 'logo.%' and name <> $2`,
          [establishmentId, filename],
        );
        await db.query(
          `insert into storage.objects (bucket_id, name, owner)
           values ($1, $2, $3::uuid)
           on conflict (bucket_id, name) do update set owner = excluded.owner, updated_at = now()`,
          [establishmentId, filename, userId],
        );
      } else {
        await db.query(`delete from storage.objects where bucket_id = $1 and name like 'logo.%'`, [establishmentId]);
      }
    }
    return db.query<{ id: string }>(`update establishments set logo_path = $2 where id = $1 returning id`, [
      establishmentId,
      filename,
    ]);
  });
  if (!rows[0]) throw new Error("forbidden");
}

async function bumpLogoVersion() {
  const jar = await cookies();
  jar.set(LOGO_VERSION_COOKIE, String(Date.now()), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export async function saveCenterLogo(formData: FormData) {
  const establishmentId = text(formData, "establishment_id");
  const { ctx, back } = await logoEditor(establishmentId);
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) fail(back, new Error("logo_type"));
  let prepared: Awaited<ReturnType<typeof prepareLogo>>;
  try {
    prepared = await prepareLogo(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  const filename = logoFileName(prepared.ext);
  try {
    if (isDemoMode()) {
      await writeDemoLogo(establishmentId, prepared.body, prepared.ext);
      await writeLogoRow(ctx.session.userId, establishmentId, filename);
    } else {
      await uploadCenterLogo(establishmentId, filename, prepared.body, prepared.mime);
      await writeLogoRow(ctx.session.userId, establishmentId, filename);
    }
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  await bumpLogoVersion();
  revalidatePath("/center");
  revalidatePath("/establishments");
  revalidatePath("/");
  redirect(back);
}

/** Devise du centre : le directeur pour son centre, le super administrateur pour tout centre. Vide = rien affiché. */
export async function saveCenterMotto(formData: FormData) {
  const establishmentId = text(formData, "establishment_id");
  const { ctx, back } = await logoEditor(establishmentId);
  try {
    const rows = await withUser(ctx.session.userId, (db) =>
      db.query<{ id: string }>(`update establishments set motto = $2 where id = $1 returning id`, [
        establishmentId,
        text(formData, "motto") || null,
      ]),
    );
    if (!rows[0]) throw new Error("forbidden");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/center");
  revalidatePath("/establishments");
  revalidatePath("/", "layout");
  redirect(back);
}

export async function removeCenterLogo(formData: FormData) {
  const establishmentId = text(formData, "establishment_id");
  const { ctx, back } = await logoEditor(establishmentId);
  try {
    if (isDemoMode()) await removeDemoLogo(establishmentId);
    else await removeCenterLogoFiles(establishmentId);
    await writeLogoRow(ctx.session.userId, establishmentId, null);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  await bumpLogoVersion();
  revalidatePath("/center");
  revalidatePath("/establishments");
  revalidatePath("/");
  redirect(back);
}

// ---------------------------------------------------------------- 1.2.0 (lot B): centre configuration
function nextPath(formData: FormData, fallback: string) {
  const next = text(formData, "next");
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

async function centerManager(formData: FormData, fallback: string) {
  const ctx = await requireProfile();
  const back = nextPath(formData, fallback);
  const establishmentId = text(formData, "establishment_id") || ctx.profile.establishmentId || "";
  const allowed =
    ctx.profile.role === "super_admin" || (ctx.profile.role === "center_admin" && establishmentId === ctx.profile.establishmentId);
  if (!allowed || !establishmentId) fail(back, new Error("forbidden"));
  return { ctx, back, establishmentId };
}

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

export async function addRestDate(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  const onDate = text(formData, "on_date");
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(onDate)) throw new Error("invalid");
    await withUser(ctx.session.userId, (db) =>
      db.query(
        `insert into center_rest_dates (establishment_id, on_date, label) values ($1, $2, $3)
         on conflict (establishment_id, on_date) do update set label = excluded.label`,
        [establishmentId, onDate, text(formData, "label") || null],
      ),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function deleteRestDate(formData: FormData) {
  const { ctx, back, establishmentId } = await centerManager(formData, "/center?tab=config");
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(`delete from center_rest_dates where id = $1 and establishment_id = $2`, [text(formData, "id"), establishmentId]),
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
