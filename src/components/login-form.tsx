"use client";

import { useState } from "react";
import { login } from "@/server/actions/auth";
import { useI18n } from "@/lib/i18n/provider";
import { Field } from "./ui-bits";
import { SubmitButton } from "./submit-button";
import { Input } from "./ui/input";

export function LoginForm({
  demo,
  password,
  accounts,
}: {
  demo: boolean;
  password: string;
  accounts: { email: string; role: string }[];
}) {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  return (
    <form action={login} className="grid gap-4">
      <Field label={t("login.email")}>
        <Input name="email" type="email" dir="ltr" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label={t("login.password")}>
        <Input name="password" type="password" dir="ltr" autoComplete="current-password" required value={pass} onChange={(event) => setPass(event.target.value)} />
      </Field>
      <SubmitButton label={t("login.submit")} pendingLabel={t("login.pending")} />
      {demo ? (
        <div className="grid gap-2 border-t border-border pt-4">
          <p className="text-sm font-medium">{t("login.demoTitle")}</p>
          <p className="text-xs text-muted-foreground">{t("login.demoPassword", { password })}</p>
          <div className="grid gap-2">
            {accounts.map((account) => (
              <button
                key={account.email}
                type="button"
                className="rounded-md border border-border bg-background px-3 py-2 text-start text-sm hover:bg-accent"
                onClick={() => {
                  setEmail(account.email);
                  setPass(password);
                }}
              >
                {t(`role.${account.role}`)}
                <span className="mt-0.5 block text-xs text-muted-foreground" dir="ltr">
                  {account.email}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}
