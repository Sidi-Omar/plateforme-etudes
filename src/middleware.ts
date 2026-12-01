import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readDemoCookie } from "@/lib/auth/demo-cookie";
import { DEMO_COOKIE } from "@/lib/cookies";
import { isDemoMode } from "@/lib/mode";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname === "/sw.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/icon") ||
    pathname.startsWith("/brand/")
  ) {
    return NextResponse.next();
  }
  const isPublic =
    pathname === "/login" ||
    pathname.startsWith("/r/") ||
    pathname === "/confidentialite" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/logo/") ||
    pathname === "/setup";

  if (!isDemoMode() && pathname.startsWith("/r/") && request.headers.get("x-forwarded-proto") === "http") {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 308);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);

  if (isDemoMode()) {
    const userId = await readDemoCookie(request.cookies.get(DEMO_COOKIE)?.value);
    if (!userId && !isPublic) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (userId && pathname === "/login") {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    if (!isPublic) return NextResponse.redirect(new URL("/login?error=setup", request.url));
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        for (const cookie of cookiesToSet) request.cookies.set(cookie.name, cookie.value);
        response = NextResponse.next({ request: { headers: requestHeaders } });
        for (const cookie of cookiesToSet) {
          response.cookies.set(cookie.name, cookie.value, cookie.options);
        }
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user && !isPublic) return NextResponse.redirect(new URL("/login", request.url));
  if (data.user && pathname === "/login") return NextResponse.redirect(new URL("/", request.url));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon-192.png|icon-512.png|manifest.webmanifest).*)"],
};
