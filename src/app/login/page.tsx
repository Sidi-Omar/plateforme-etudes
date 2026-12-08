import { FEATURES } from "@/lib/features";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CenterMark } from "@/components/center-mark";
import { LoginForm } from "@/components/login-form";
import { PlatformMark } from "@/components/platform-mark";
import { SubmitButton } from "@/components/submit-button";
import { ErrorNote, Field } from "@/components/ui-bits";
import { Input } from "@/components/ui/input";
import { brandLabel } from "@/lib/brand";
import { withOwner } from "@/lib/db/client";
import { displayName } from "@/lib/names";
import { getLocale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, isDemoMode } from "@/lib/mode";
import { APP_VERSION } from "@/lib/version";
import { requestPasswordReset } from "@/server/actions/auth";
import { getPlatformBrand } from "@/server/brand";
import { knownCenterBrand } from "@/server/logo";
import { cachedPublic } from "@/server/public-cache";

export const dynamic = "force-dynamic";
// 1.6.9: never hold a visitor more than 15 s (the database calls give up after 10 s).
export const maxDuration = 15;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { error, sent } = await searchParams;
  const demo = isDemoMode();
  if (!demo) {
    // 1.6.9: once an administrator exists it stays known; « none yet » is never cached (setup must follow).
    const admins = await cachedPublic(
      "has-admin",
      () => withOwner((db) => db.query(`select id from profiles where role = 'super_admin' limit 1`), { read: true }),
      (rows) => rows.length > 0,
    ).catch(() => null);
    if (admins && admins.length === 0) redirect("/setup");
  }
  const locale = await getLocale();
  const t = translate(locale);
  const brand = brandLabel(await getPlatformBrand(), locale);
  const center = await knownCenterBrand();
  const title = center ? displayName({ fullName: center.name, fullNameAr: center.nameAr }, locale) : brand;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        {center ? <CenterMark name={title} src={center.src} className="size-12 text-base" /> : <PlatformMark className="h-12 w-12" />}
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">{t(FEATURES.guardians ? "login.subtitle" : "login.subtitleStaff")}</p>
        </div>
      </div>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-4 text-lg font-semibold">{t("login.title")}</h2>
        <ErrorNote code={error} t={t} />
        {sent ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{t("login.sent")}</p> : null}
        <LoginForm
          demo={demo}
          password={demo ? DEMO_PASSWORD : ""}
          accounts={demo ? DEMO_ACCOUNTS.map((account) => ({ email: account.email, role: account.role })) : []}
        />
        {demo ? null : (
          <form action={requestPasswordReset} className="mt-4 grid gap-3 border-t border-border pt-4">
            <p className="text-sm font-medium">{t("login.forgot")}</p>
            <p className="text-xs text-muted-foreground">{t("login.forgotHint")}</p>
            <Field label={t("login.email")}>
              <Input name="email" type="email" dir="ltr" autoComplete="email" required />
            </Field>
            <SubmitButton label={t("login.sendLink")} pendingLabel={t("login.pending")} />
          </form>
        )}
      </section>
      <p className="mt-4 text-center text-sm">
        <Link href="/confidentialite" className="text-primary">{t("login.privacy")}</Link>
      </p>
      <p className="mt-6 text-center text-xs text-muted-foreground">{t("app.version", { version: APP_VERSION })}</p>
    </main>
  );
}
