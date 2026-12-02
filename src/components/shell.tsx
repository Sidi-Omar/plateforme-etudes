import { FEATURES } from "@/lib/features";
import type { Establishment, Profile } from "@/lib/types";
import type { Translator } from "@/lib/i18n/translate";
import { brandLabel, type PlatformBrand } from "@/lib/brand";
import { displayName } from "@/lib/names";
import type { Locale } from "@/lib/i18n/types";
import type { DisplayPrefs } from "@/server/views";
import { APP_VERSION, APP_VERSION_DATE } from "@/lib/version";
import { logoUrl } from "@/lib/logo-url";
import { AppFrame } from "./app-frame";
import { DisplayRoot } from "./display-root";

const ALL = [
  { href: "/", key: "nav.dashboard" },
  { href: "/learners", key: "nav.learners" },
  { href: "/groups", key: "nav.groups" },
  { href: "/sessions", key: "nav.sessions" },
  { href: "/teachers", key: "nav.teachers" },
  { href: "/exams", key: "nav.exams" },
  { href: "/follow", key: "nav.follow" },
  { href: "/home-revisions", key: "nav.homeRevisions" },
  { href: "/payments", key: "nav.payments" },
  { href: "/guardians", key: "nav.guardians" },
  { href: "/pedagogy", key: "nav.pedagogy" },
  { href: "/audit", key: "nav.audit" },
  { href: "/establishments", key: "nav.establishments" },
  { href: "/settings", key: "nav.settings" },
] as const;

function linksFor(role: Profile["role"]) {
  return roleLinks(role).filter(
    (link) => (FEATURES.guardians || link.href !== "/guardians") && (FEATURES.exams || link.href !== "/exams"),
  );
}

function roleLinks(role: Profile["role"]) {
  if (role === "guardian" || role === "learner") return [{ href: "/", key: "nav.portal" }];
  const hidden = new Set(["/exams"]);
  if (role === "super_admin") {
    return ALL.filter((link) =>
      ["/", "/learners", "/groups", "/teachers", "/guardians", "/payments", "/pedagogy", "/establishments", "/settings", "/audit", "/home-revisions"].includes(link.href),
    );
  }
  if (role === "teacher") return ALL.filter((link) => ["/", "/learners", "/groups", "/sessions", "/follow", "/home-revisions"].includes(link.href));
  return ALL.filter((link) => link.href !== "/establishments" && link.href !== "/settings" && !hidden.has(link.href));
}

export function Shell({
  profile,
  establishment,
  locale,
  t,
  brand,
  display,
  logoVersion = null,
  children,
}: {
  profile: Profile;
  establishment: Establishment | null;
  locale: Locale;
  t: Translator;
  brand: PlatformBrand;
  display: DisplayPrefs;
  logoVersion?: string | null;
  children: React.ReactNode;
}) {
  const links = [
    ...linksFor(profile.role).map((link) => ({ href: link.href, label: t(link.key) })),
    ...(profile.role === "center_admin" ? [{ href: "/center", label: t("nav.center") }] : []),
  ];
  const platform = brandLabel(brand, locale);
  const center = establishment
    ? displayName({ fullName: establishment.name, fullNameAr: establishment.nameAr }, locale)
    : platform;
  return (
    <div className="flex min-h-dvh flex-col">
      <DisplayRoot textSize={display.textSize} density={display.density} />
      <AppFrame
        links={links}
        platform={platform}
        center={center}
        markSrc={establishment?.logoPath ? logoUrl(establishment.id, logoVersion) : null}
        platformMark={!establishment}
        who={`${displayName(profile, locale)} · ${t(`role.${profile.role}`)}`}
        person={{ name: displayName(profile, locale), role: profile.role, roleLabel: t(`role.${profile.role}`) }}
        version={t("app.version", { version: APP_VERSION })}
        versionNumber={APP_VERSION}
        versionDate={APP_VERSION_DATE}
        homeLabel={t("nav.dashboard")}
        crumbLabel={t("chrome.breadcrumb")}
        menuLabel={t("chrome.menu")}
        collapseLabel={t("chrome.collapse")}
        expandLabel={t("chrome.expand")}
        logoutLabel={t("nav.logout")}
        accountLabel={t("nav.account")}
        accountHref="/account"
        motto={establishment?.motto?.trim() ?? ""}
        backLabel={t("chrome.back")}
        parentLabel={t("chrome.parent")}
      >
        {children}
      </AppFrame>
    </div>
  );
}
