"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/server/queries";
import { assertScreen, clearView, deleteSavedView, renameSavedView, shareSavedView, writeDashboard, writeDisplay, writeNamedView, writeView } from "@/server/views";

function pathOf(value: FormDataEntryValue | null) {
  const path = String(value ?? "/");
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("://")) return "/";
  return path.split("?")[0] || "/";
}

function payload(formData: FormData) {
  const columns = String(formData.get("columns") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const sortKey = String(formData.get("sort_key") ?? "") || null;
  const sortDir = formData.get("sort_dir") === "desc" ? "desc" : "asc";
  const pageSize = Number(formData.get("page_size") ?? 25);
  let filters: Record<string, string> = {};
  try {
    filters = JSON.parse(String(formData.get("filters") ?? "{}")) as Record<string, string>;
  } catch {
    filters = {};
  }
  return { columns, sortKey, sortDir: sortDir as "asc" | "desc", filters, pageSize };
}

export async function saveViewPreference(formData: FormData) {
  const ctx = await requireProfile();
  const screen = assertScreen(String(formData.get("screen") ?? ""), ctx.profile.role);
  await writeView(ctx.profile, screen, payload(formData));
  revalidatePath(pathOf(formData.get("path")));
}

export async function resetViewPreference(formData: FormData) {
  const ctx = await requireProfile();
  const screen = assertScreen(String(formData.get("screen") ?? ""), ctx.profile.role);
  await clearView(ctx.profile, screen);
  revalidatePath(pathOf(formData.get("path")));
}

export async function saveNamedView(formData: FormData) {
  const ctx = await requireProfile();
  const screen = assertScreen(String(formData.get("screen") ?? ""), ctx.profile.role);
  const body = payload(formData);
  await writeNamedView(ctx.profile, screen, {
    ...body,
    name: String(formData.get("name") ?? ""),
    shared: formData.get("shared") === "on",
  });
  revalidatePath(pathOf(formData.get("path")));
}

function viewId(value: FormDataEntryValue | null) {
  const id = String(value ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("invalid");
  return id;
}

export async function renameAccountView(formData: FormData) {
  const ctx = await requireProfile();
  await renameSavedView(ctx.profile, viewId(formData.get("id")), String(formData.get("name") ?? ""));
  revalidatePath("/account");
}

export async function deleteAccountView(formData: FormData) {
  const ctx = await requireProfile();
  await deleteSavedView(ctx.profile, viewId(formData.get("id")));
  revalidatePath("/account");
}

export async function shareAccountView(formData: FormData) {
  const ctx = await requireProfile();
  await shareSavedView(ctx.profile, viewId(formData.get("id")), formData.get("shared") === "on" || formData.get("shared") === "true");
  revalidatePath("/account");
}

export async function saveDisplay(formData: FormData) {
  const ctx = await requireProfile();
  await writeDisplay(ctx.profile, formData.get("text_size"), formData.get("density"), formData.get("circle_parts"));
  revalidatePath("/", "layout");
}

export async function saveDashboardLayout(formData: FormData) {
  const ctx = await requireProfile();
  let blocks: unknown = [];
  try {
    blocks = JSON.parse(String(formData.get("blocks") ?? "[]"));
  } catch {
    blocks = [];
  }
  await writeDashboard(ctx.profile, blocks);
  revalidatePath("/");
}
