import QRCode from "qrcode";
import { CopyLink } from "@/components/copy-link";
import { SubmitButton } from "@/components/submit-button";
import type { Translator } from "@/lib/i18n/translate";
import { renewHomeLink, revokeHomeLink, saveHomeLink } from "@/server/actions/home-revisions";

export async function HomeLinkPanel({
  learnerId,
  enabled,
  active,
  url,
  t,
}: {
  learnerId: string;
  enabled: boolean;
  active: boolean | null;
  url: string | null;
  t: Translator;
}) {
  const svg = url ? await QRCode.toString(url, { type: "svg", margin: 1, width: 220 }) : null;
  const download = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;
  const whatsapp = url ? `https://wa.me/?text=${encodeURIComponent(t("home.whatsapp", { url }))}` : null;
  return (
    <section className="mt-8 card-edu p-4">
      <h2 className="font-semibold">{t("home.linkTitle")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("home.linkHint")}</p>
      {!enabled ? <p className="mt-3 text-sm">{t("home.centerOff")}</p> : null}
      {enabled && active === null ? (
        <form action={saveHomeLink} className="mt-3">
          <input type="hidden" name="learner_id" value={learnerId} />
          <SubmitButton label={t("home.create")} pendingLabel={t("common.saving")} />
        </form>
      ) : null}
      {enabled && active === false ? <p className="mt-3 text-sm">{t("home.inactive")}</p> : null}
      {enabled && active === true && !url ? <p className="mt-3 text-sm">{t("home.activeHidden")}</p> : null}
      {url && svg && download && whatsapp ? (
        <div className="mt-3 grid gap-3">
          <p className="break-all text-sm" dir="ltr">
            {url}
          </p>
          <div className="flex flex-wrap gap-2">
            <CopyLink value={url} label={t("home.copy")} copied={t("home.copied")} />
            <a className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm" href={whatsapp}>
              {t("home.whatsappButton")}
            </a>
            <a className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm" href={download} download="lien-revision.svg">
              {t("home.download")}
            </a>
          </div>
          <div className="w-fit rounded-md bg-card p-2" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      ) : null}
      {enabled && active !== null ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {active ? (
            <form action={revokeHomeLink}>
              <input type="hidden" name="learner_id" value={learnerId} />
              <SubmitButton label={t("home.revoke")} pendingLabel={t("common.saving")} />
            </form>
          ) : null}
          <form action={renewHomeLink}>
            <input type="hidden" name="learner_id" value={learnerId} />
            <SubmitButton label={t("home.renew")} pendingLabel={t("common.saving")} />
          </form>
        </div>
      ) : null}
    </section>
  );
}
