import { CENTER_LIST_SQL } from "@/lib/core/dashboard-sql";
import { asNumber, asText } from "@/lib/db/map";
import { read } from "./context";

export async function listEstablishments() {
  return read(async (db) => {
    const rows = await db.query(CENTER_LIST_SQL);
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      nameAr: asText(row.name_ar),
      city: asText(row.city),
      riwayah: (row.riwayah === "hafs" ? "hafs" : "warsh") as "warsh" | "hafs",
      phone: asText(row.phone),
      email: asText(row.email),
      active: row.active !== false,
      learners: asNumber(row.learners),
      directors: asNumber(row.directors),
      teachers: asNumber(row.teachers),
      logoPath: row.logo_path === "logo.png" || row.logo_path === "logo.svg" ? String(row.logo_path) : null,
      motto: asText(row.motto),
    }));
  });
}
