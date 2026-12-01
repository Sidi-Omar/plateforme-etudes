import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const TYPES = new Set(["invite", "recovery", "signup", "email", "magiclink", "email_change"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash") ?? "";
  const type = url.searchParams.get("type") ?? "";
  if (!tokenHash || !TYPES.has(type)) {
    return NextResponse.redirect(new URL("/login?error=credentials", url.origin));
  }
  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
  if (error) return NextResponse.redirect(new URL("/login?error=credentials", url.origin));
  const next = type === "invite" || type === "recovery" ? "/auth/password" : "/";
  return NextResponse.redirect(new URL(next, url.origin));
}
