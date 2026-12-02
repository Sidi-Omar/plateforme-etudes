import { updateOwnPassword } from "@/server/actions/auth";
import { ErrorNote, Field } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { translate } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/locale";

export const dynamic = "force-dynamic";

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = translate(await getLocale());
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <h1 className="mb-2 text-2xl font-semibold">{t("auth.passwordTitle")}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t("auth.passwordHint")}</p>
      <ErrorNote code={error} t={t} />
      <form action={updateOwnPassword} className="grid gap-4 rounded-2xl bg-card p-5 shadow-sm">
        <Field label={t("auth.newPassword")}>
          <Input name="password" type="password" dir="ltr" minLength={8} required autoComplete="new-password" />
        </Field>
        <Field label={t("auth.confirmPassword")}>
          <Input name="confirm" type="password" dir="ltr" minLength={8} required autoComplete="new-password" />
        </Field>
        <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
      </form>
    </main>
  );
}
