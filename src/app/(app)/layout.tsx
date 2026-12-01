import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { requireProfile } from "@/server/queries";
import { loadDisplay } from "@/server/views";
import { LOGO_VERSION_COOKIE } from "@/server/logo";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireProfile();
  if (ctx.profile.role === "guardian" || ctx.profile.role === "learner") {
    const path = (await headers()).get("x-pathname") ?? "";
    if (path !== "/" && path !== "/more" && path !== "/account") redirect("/");
  }
  const display = await loadDisplay(ctx.profile);
  const logoVersion = (await cookies()).get(LOGO_VERSION_COOKIE)?.value ?? null;
  return (
    <Shell
      profile={ctx.profile}
      establishment={ctx.establishment}
      locale={ctx.locale}
      t={ctx.t}
      brand={ctx.brand}
      display={display}
      logoVersion={logoVersion}
    >
      {children}
    </Shell>
  );
}
