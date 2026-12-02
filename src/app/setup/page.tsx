import { redirect } from "next/navigation";
import { bootstrapSuperAdmin } from "@/server/actions/auth";
import { ErrorNote, Field } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { withOwner } from "@/lib/db/client";
import { translate } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/locale";
import { isDemoMode } from "@/lib/mode";

export const dynamic = "force-dynamic";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (isDemoMode()) redirect("/login");
  const existing = await withOwner((db) => db.query(`select id from profiles where role = 'super_admin' limit 1`)).catch(() => []);
  if (existing.length) redirect("/login");
  const { error } = await searchParams;
  const t = translate(await getLocale());
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <h1 className="mb-2 text-2xl font-semibold">{t("setup.title")}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t("setup.hint")}</p>
      <ErrorNote code={error} t={t} />
      <form action={bootstrapSuperAdmin} className="grid gap-4 rounded-2xl bg-card p-5 shadow-sm">
        <Field label={t("common.name")}>
          <Input name="full_name" dir="ltr" required />
        </Field>
        <Field label={t("common.nameAr")}>
          <Input name="full_name_ar" dir="rtl" />
        </Field>
        <Field label={t("login.email")}>
          <Input name="email" type="email" dir="ltr" required autoComplete="email" />
        </Field>
        <p className="text-sm text-muted-foreground">{t("setup.mail")}</p>
        <SubmitButton label={t("setup.submit")} pendingLabel={t("login.pending")} />
      </form>
    </main>
  );
}
