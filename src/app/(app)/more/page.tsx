import Link from "next/link";
import { LocaleSwitch } from "@/components/locale-switch";
import { Select } from "@/components/ui/select";
import { logout } from "@/server/actions/auth";
import { saveRiwayah } from "@/server/actions/centers";
import { requireProfile } from "@/server/queries";
import { FEATURES } from "@/lib/features";

export default async function MorePage() {
  const ctx = await requireProfile();
  const portal = ctx.profile.role === "guardian" || ctx.profile.role === "learner";
  const links = portal
    ? []
    : ctx.profile.role === "super_admin"
      ? [
          ["/pedagogy", "nav.pedagogy"],
          ["/groups", "nav.groups"],
          ["/teachers", "nav.teachers"],
          ["/payments", "nav.payments"],
          ["/guardians", "nav.guardians"],
          ["/settings", "nav.settings"],
          ["/establishments", "nav.establishments"],
          ["/audit", "nav.audit"],
          ["/home-revisions", "nav.homeRevisions"],
          ["/learners", "nav.learners"],
        ]
      : ctx.profile.role === "teacher"
        ? [
            ["/sessions", "nav.sessions"],
            ["/groups", "nav.groups"],
            ["/home-revisions", "nav.homeRevisions"],
          ]
        : [
            ["/teachers", "nav.teachers"],
            ["/payments", "nav.payments"],
            ["/guardians", "nav.guardians"],
            ["/audit", "nav.audit"],
            ["/home-revisions", "nav.homeRevisions"],
            ["/sessions", "nav.sessions"],
            ["/pedagogy", "nav.pedagogy"],
          ];
  const shown = links.filter(([href]) => FEATURES.guardians || href !== "/guardians");
  return (
    <div className="grid gap-3">
      <h1 className="text-2xl font-semibold">{ctx.t("nav.more")}</h1>
      {portal ? <p className="text-sm text-muted-foreground">{ctx.t("portal.readonly")}</p> : null}
      {shown.map(([href, key]) => (
        <Link key={href} href={href} className="card-edu px-4 py-3">
          {ctx.t(key)}
        </Link>
      ))}
      {ctx.profile.role === "center_admin" && ctx.profile.establishmentId ? (
        <form action={saveRiwayah} className="flex flex-wrap items-center gap-3 card-edu px-4 py-3">
          <label className="text-sm font-medium" htmlFor="riwayah">
            {ctx.t("memo.reading")}
          </label>
          <Select id="riwayah" name="riwayah" defaultValue={ctx.establishment?.riwayah ?? "warsh"}>
            <option value="warsh">{ctx.t("memo.warsh")}</option>
            <option value="hafs">{ctx.t("memo.hafs")}</option>
          </Select>
          <input type="hidden" name="next" value="/more" />
          <button className="text-sm text-primary" type="submit">
            {ctx.t("common.save")}
          </button>
        </form>
      ) : null}
      <div className="flex items-center justify-between card-edu px-4 py-3">
        <LocaleSwitch />
        <form action={logout}>
          <button className="text-sm" type="submit">
            {ctx.t("nav.logout")}
          </button>
        </form>
      </div>
    </div>
  );
}
