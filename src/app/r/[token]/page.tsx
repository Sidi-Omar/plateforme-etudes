import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeDeclareForm } from "@/components/home-declare-form";
import { LocaleSwitch } from "@/components/locale-switch";
import { SubmitButton } from "@/components/submit-button";
import { zonedToday } from "@/lib/core/dates";
import { withOwner } from "@/lib/db/client";
import { translate } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/locale";
import { hizbNamesAr } from "@/modules/quran/hizb-names";
import { acceptHomeLink } from "@/server/actions";

const STATUSES = new Set(["invalid", "revoked", "disabled", "future", "range", "limit", "rate", "consent"]);

export default async function HomeRevisionPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const query = await searchParams;
  const locale = await getLocale();
  const t = translate(locale);
  const rows = await withOwner((db) =>
    db.query<{ status: string; given_name: string | null; given_name_ar: string | null; consented: boolean }>(
      `select status, given_name, given_name_ar, consented from public.home_revision_lookup($1)`,
      [token],
    ),
  );
  const row = rows[0];
  const status = row?.status ?? "invalid";
  const given = locale === "ar" ? row?.given_name_ar || row?.given_name : row?.given_name;
  const consented = Boolean(row?.consented);
  const error = STATUSES.has(query.error ?? "") ? query.error : null;
  return (
    <main className="mx-auto grid min-h-screen max-w-lg gap-4 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t("home.title")}</h1>
        <LocaleSwitch />
      </div>
      {status !== "ok" ? (
        <p className="card-edu p-4 text-sm">{t(`home.${status}`)}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("home.hello", { name: given ?? "" })}</p>
          {query.sent ? <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{t("home.sent")}</p> : null}
          {error ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm">{t(`home.${error}`)}</p> : null}
          {consented ? (
            <HomeDeclareForm token={token} today={zonedToday().iso} names={hizbNamesAr()} />
          ) : (
            <form action={acceptHomeLink} className="grid gap-4 card-edu p-4">
              <h2 className="text-lg font-semibold">{t("home.consentTitle")}</h2>
              <label className="flex items-start gap-3 text-sm">
                <input className="mt-1 size-5" type="checkbox" name="accepted" required />
                <span>{t("home.consentBody")}</span>
              </label>
              <p className="text-sm">
                <Link href="/confidentialite" className="text-primary">{t("privacy.title")}</Link>
              </p>
              <input type="hidden" name="token" value={token} />
              <SubmitButton label={t("home.consentAccept")} pendingLabel={t("home.send")} />
            </form>
          )}
        </>
      )}
    </main>
  );
}
