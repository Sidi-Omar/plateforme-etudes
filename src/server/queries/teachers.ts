import { asText } from "@/lib/db/map";
import type { Teacher } from "@/lib/types";
import { read } from "./context";

export async function listTeachers(): Promise<Teacher[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select id, full_name, full_name_ar, phone, active, email, login from (
         select id, full_name, full_name_ar, phone, active,
                private.portal_login_email(id) as email, true as login, duty
         from profiles_directory where role = 'teacher'
         union all
         select id, full_name, full_name_ar, phone, true, email, false, duty
         from center_staff
       ) people
       order by active desc, full_name_ar nulls last, full_name`,
    );
    return rows.map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      fullNameAr: asText(row.full_name_ar),
      phone: asText(row.phone),
      email: asText(row.email),
      active: Boolean(row.active),
      login: Boolean(row.login),
      duty: asText(row.duty),
    }));
  });
}

export async function listDirectors(establishmentId: string) {
  return read(async (db) => {
    const rows = await db.query(
      `select d.id, d.full_name, d.full_name_ar, d.phone, d.active,
              private.portal_login_email(d.id) as email
       from profiles_directory d
       where d.role = 'center_admin' and d.establishment_id = $1
       order by d.active desc, d.full_name`,
      [establishmentId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      fullNameAr: asText(row.full_name_ar),
      phone: asText(row.phone),
      email: asText(row.email),
      active: Boolean(row.active),
    }));
  });
}
