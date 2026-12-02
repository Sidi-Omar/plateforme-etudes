import { redirect } from "next/navigation";
import { parsePace, type Pace } from "@/modules/quran/evaluation";
import { dbError } from "../errors";
import { requireProfile } from "../queries";

export function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

export function fail(path: string, error: unknown): never {
  const code = error instanceof Error && !error.message.includes(" ") ? dbError(error) : dbError(error);
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${code}`);
}

export function paceOf(formData: FormData, key = "pace_denominator"): Pace {
  return parsePace(text(formData, key));
}

export function isNextRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

export function reasonOrFail(formData: FormData, back: string) {
  const reason = text(formData, "reason");
  if (reason.length < 2) fail(back, new Error("reason_required"));
  return reason;
}

// ---------------------------------------------------------------- 1.2.0 (lot B): centre configuration
function nextPath(formData: FormData, fallback: string) {
  const next = text(formData, "next");
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

export async function centerManager(formData: FormData, fallback: string) {
  const ctx = await requireProfile();
  const back = nextPath(formData, fallback);
  const establishmentId = text(formData, "establishment_id") || ctx.profile.establishmentId || "";
  const allowed =
    ctx.profile.role === "super_admin" || (ctx.profile.role === "center_admin" && establishmentId === ctx.profile.establishmentId);
  if (!allowed || !establishmentId) fail(back, new Error("forbidden"));
  return { ctx, back, establishmentId };
}
