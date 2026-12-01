import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { readDemoCookie } from "./demo-cookie";
import { DEMO_COOKIE } from "@/lib/cookies";
import { isDemoMode } from "@/lib/mode";

export type Session = { userId: string; email: string };

export async function createSupabaseServer() {
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (cookiesToSet) => {
          try {
            for (const cookie of cookiesToSet) {
              jar.set(cookie.name, cookie.value, cookie.options);
            }
          } catch {
            // Server Components cannot always write cookies; middleware refreshes the session.
          }
        },
      },
    },
  );
}

export async function getSession(): Promise<Session | null> {
  if (isDemoMode()) {
    const jar = await cookies();
    const userId = await readDemoCookie(jar.get(DEMO_COOKIE)?.value);
    return userId ? { userId, email: "" } : null;
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return { userId: data.user.id, email: data.user.email ?? "" };
}
