"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  BookOpen,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  House,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Receipt,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { logout } from "@/server/actions/auth";
import { AboutDialog } from "./about-dialog";
import { NavLink } from "./nav-link";
import { LocaleSwitch } from "./locale-switch";
import { CenterMark } from "./center-mark";
import { PlatformMark } from "./platform-mark";
import type { Profile } from "@/lib/types";
import { Button } from "./ui/button";
import { NavBack } from "./nav-back";
import { BreadcrumbProvider, useBreadcrumbTitle } from "./breadcrumb-current";
import { PaletteChoices } from "./palette-switch";
import { useDismiss } from "@/lib/use-dismiss";
import { useI18n } from "@/lib/i18n/provider";
import { personInitials } from "@/lib/initials";

const ICONS: Record<string, typeof LayoutDashboard> = {
  "/": LayoutDashboard,
  "/learners": GraduationCap,
  "/groups": Users,
  "/sessions": CalendarDays,
  "/teachers": Users,
  "/exams": ClipboardList,
  "/follow": BookOpen,
  "/home-revisions": House,
  "/payments": Receipt,
  "/guardians": Users,
  "/audit": ScrollText,
  "/establishments": LayoutDashboard,
  "/settings": Settings,
  "/pedagogy": BookOpen,
  "/account": SlidersHorizontal,
  "/center": Building2,
};

export function AppFrame({
  links,
  platform,
  center,
  who,
  person,
  version,
  versionNumber,
  versionDate,
  homeLabel,
  crumbLabel,
  menuLabel,
  collapseLabel,
  expandLabel,
  logoutLabel,
  accountLabel,
  accountHref,
  motto,
  backLabel,
  parentLabel,
  markSrc,
  platformMark,
  children,
}: {
  links: { href: string; label: string }[];
  platform: string;
  center: string;
  markSrc: string | null;
  platformMark: boolean;
  who: string;
  person: { name: string; role: Profile["role"]; roleLabel: string };
  version: string;
  versionNumber: string;
  versionDate: string;
  homeLabel: string;
  crumbLabel: string;
  menuLabel: string;
  collapseLabel: string;
  expandLabel: string;
  logoutLabel: string;
  accountLabel: string;
  accountHref: string;
  motto: string;
  backLabel: string;
  parentLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("sidebar-collapsed") === "1");
  }, []);

  useEffect(() => {
    setDrawer(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawer) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawer]);

  function toggleCollapsed() {
    setCollapsed((value) => {
      window.localStorage.setItem("sidebar-collapsed", value ? "0" : "1");
      return !value;
    });
  }

  const parts = pathname.split("/").filter(Boolean);
  const section = parts[0] ? links.find((link) => link.href === `/${parts[0]}`) : undefined;
  // 1.5.8: on the staff home the page title lives in the second header row (title on one side, back buttons on the other).
  const homeTitle = pathname === "/" && (person.role === "center_admin" || person.role === "teacher") ? homeLabel : null;

  const nav = (compact: boolean) =>
    links.map((link) => {
      const Icon = ICONS[link.href] ?? LayoutDashboard;
      return (
        <NavLink key={link.href} href={link.href} compact={compact}>
          <Icon className="size-4 shrink-0" aria-hidden />
          {compact ? <span className="sr-only">{link.label}</span> : <span className="truncate">{link.label}</span>}
        </NavLink>
      );
    });

  return (
    <BreadcrumbProvider>
    <div className="app-viewport flex h-dvh min-h-0 flex-1">
      <aside
        className={`sidebar no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar px-2 py-4 text-sidebar-foreground md:flex ${collapsed ? "w-[4.5rem]" : "w-64"}`}
      >
        <Link href="/" className="mb-4 flex items-center gap-3 px-2">
          {platformMark ? <PlatformMark className="h-10 w-10 shrink-0" /> : <CenterMark name={center} src={markSrc} />}
          {collapsed ? null : <span className="block min-w-0 truncate font-semibold">{platformMark ? platform : center}</span>}
        </Link>
        <nav className="grid gap-1 overflow-y-auto" aria-label={menuLabel}>
          {nav(collapsed)}
        </nav>
        <div className="mt-auto grid gap-3 pt-4">
          <p className={`flex items-center gap-2 px-2 text-xs ${collapsed ? "sr-only" : ""}`}>
            <AboutDialog version={versionNumber} versionLabel={version} versionDate={versionDate} center={center} markSrc={markSrc}>
              {platformMark ? null : <PlatformMark className="size-5" />}
            </AboutDialog>
          </p>
          <Button type="button" variant="secondary" onClick={toggleCollapsed} aria-pressed={collapsed}>
            <PanelLeft className="size-4" aria-hidden />
            {collapsed ? <span className="sr-only">{expandLabel}</span> : collapseLabel}
          </Button>
        </div>
      </aside>
      <div className="app-viewport flex h-dvh min-w-0 flex-1 flex-col" data-testid="app-column">
        {/* 1.2.5: two rows and a single bottom border. Row 1: identity and tools. Row 2 (muted): back, parent, breadcrumb. */}
        <header data-testid="app-header" className="no-print shrink-0 border-b border-border bg-card text-card-foreground">
          <div className="flex min-h-12 items-center gap-2 px-3 py-1.5 sm:min-h-14 sm:gap-3 sm:py-2 sm:px-5" data-testid="header-main">
            <Button type="button" variant="secondary" className="shrink-0 md:hidden" onClick={() => setDrawer(true)} aria-label={menuLabel}>
              <Menu className="size-4" aria-hidden />
              <span className="sr-only">{menuLabel}</span>
            </Button>
            <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg md:hidden" data-testid="header-brand">
              {platformMark ? (
                <PlatformMark className="size-[38px] shrink-0 rounded-[10px]" />
              ) : (
                <CenterMark name={center} src={markSrc} className="size-[38px] rounded-[10px] text-xs" />
              )}
              <span className="min-w-0">
                <span className="block truncate text-[15px] leading-tight font-bold text-primary sm:text-lg" data-testid="header-center">
                  {center}
                </span>
                {motto ? <span className="hidden truncate text-xs text-muted-foreground sm:block">{motto}</span> : null}
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 ms-auto" data-testid="header-tools">
              <AccountMenu who={who} person={person} accountLabel={accountLabel} accountHref={accountHref} logoutLabel={logoutLabel} />
            </div>
          </div>
          {pathname === "/sessions/learner" ? null : (
            <div className="flex min-h-11 items-center gap-2 bg-muted px-3 py-1 sm:min-h-12 sm:py-1.5 sm:gap-3 sm:px-5" data-testid="header-nav">
              {homeTitle ? (
                <h1 className="min-w-0 flex-1 truncate text-base leading-tight font-semibold sm:text-xl" data-testid="page-title">
                  {homeTitle}
                </h1>
              ) : null}
              {/* Req-167.a: on the home page the lone « Tableau de bord » crumb would repeat the page title. */}
              {homeTitle ? null : <AppBreadcrumbs homeLabel={homeLabel} section={section} crumbLabel={crumbLabel} pathname={pathname} />}
              {/* 1.5.9: on every page the title or breadcrumb sits at the start and Retour / Page parente at the end,
                  even when there is no breadcrumb. */}
              <div className="ms-auto shrink-0">
                <Suspense fallback={null}>
                  <NavBack backLabel={backLabel} parentLabel={parentLabel} />
                </Suspense>
              </div>
            </div>
          )}
        </header>
        <main className="app-scroll min-h-0 flex-1 overflow-auto px-4 py-4">{children}</main>
      </div>
      {drawer ? (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button type="button" className="absolute inset-0 bg-foreground/40" aria-label={menuLabel} onClick={() => setDrawer(false)} />
          {/* 1.5.7: one column as wide as its labels; no close button (a tap outside, a link or Échap closes it). */}
          <aside
            className="sidebar absolute inset-y-0 start-0 flex w-max min-w-48 max-w-[75vw] flex-col gap-3 bg-sidebar p-3 text-sidebar-foreground shadow-lg"
            data-testid="mobile-drawer"
          >
            <span className="flex min-w-0 items-center gap-2 font-semibold">
              {platformMark ? <PlatformMark className="h-9 w-9 shrink-0" /> : <CenterMark name={center} src={markSrc} />}
              <span className="truncate">{platformMark ? platform : center}</span>
            </span>
            <nav className="grid gap-1 overflow-y-auto">{nav(false)}</nav>
            <p className="mt-auto flex items-center gap-2 px-2 pt-2 text-xs">
              <AboutDialog version={versionNumber} versionLabel={version} versionDate={versionDate} center={center} markSrc={markSrc}>
                {platformMark ? null : <PlatformMark className="size-5" />}
              </AboutDialog>
            </p>
          </aside>
        </div>
      ) : null}
    </div>
    </BreadcrumbProvider>
  );
}

function AppBreadcrumbs({
  homeLabel,
  section,
  crumbLabel,
  pathname,
}: {
  homeLabel: string;
  section?: { href: string; label: string };
  crumbLabel: string;
  pathname: string;
}) {
  const title = useBreadcrumbTitle();
  const crumbs = [{ href: "/", label: homeLabel }];
  if (section && section.href !== "/") crumbs.push(section);
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length >= 2 && title && title !== homeLabel && title !== section?.label) {
    crumbs.push({ href: pathname, label: title });
  }
  if (crumbs.length <= 1) return null;
  return (
    <nav aria-label={crumbLabel} className="min-w-0 flex-1" data-testid="breadcrumb">
      <ol className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${crumb.href}-${crumb.label}`} className={`flex items-center gap-1 ${last ? "min-w-0" : "shrink-0"}`}>
              {index > 0 ? <ChevronRight className="size-3.5 shrink-0 opacity-60 rtl:rotate-180" aria-hidden /> : null}
              <Link
                href={crumb.href}
                aria-current={last ? "page" : undefined}
                className={`truncate underline-offset-2 hover:underline ${last ? "font-semibold text-foreground" : ""}`}
              >
                {crumb.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// 1.2.5: role colours come from the palette tokens, so the pill follows the chosen palette.
const ROLE_BADGE: Partial<Record<Profile["role"], string>> = {
  super_admin: "bg-primary text-primary-foreground",
  center_admin: "bg-accent text-accent-foreground",
  teacher: "bg-muted text-foreground ring-1 ring-border",
};

function AccountMenu({
  who,
  person,
  logoutLabel,
}: {
  who: string;
  person: { name: string; role: Profile["role"]; roleLabel: string };
  accountLabel: string;
  accountHref: string;
  logoutLabel: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useDismiss(open, () => setOpen(false));
  const badge = ROLE_BADGE[person.role] ?? "bg-muted text-muted-foreground";
  const initial = personInitials(person.name);
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card p-0.5 text-start sm:p-1 text-foreground transition-colors hover:bg-muted sm:pe-3"
        aria-label={who}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="account-card"
        data-role={person.role}
        onClick={() => setOpen((value) => !value)}
      >
        <span
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm sm:size-9 font-semibold text-primary-foreground"
          aria-hidden
          data-testid="account-initial"
        >
          {initial}
        </span>
        {/* 1.5.8: on a phone the role shows next to the initial; the name stays for screen readers and tests. */}
        <span className="flex min-w-0 flex-col leading-tight max-sm:pe-2">
          <span className="max-w-40 truncate text-sm font-semibold max-sm:sr-only" data-testid="account-name">{person.name}</span>
          <span className={`mt-0.5 w-fit rounded-full px-2 py-px text-xs font-medium ${badge}`} data-testid="account-role">{person.roleLabel}</span>
        </span>
      </button>
      {open ? (
        <div role="menu" data-testid="account-menu" className="absolute end-0 z-30 mt-1 grid min-w-64 max-w-[calc(100vw-1.5rem)] gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-md">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground" aria-hidden>
              {initial}
            </span>
            <div className="min-w-0">
              <p className="font-semibold break-words text-primary">{person.name}</p>
              <p className={`mt-0.5 w-fit rounded-full px-2 py-px text-xs font-medium ${badge}`}>{person.roleLabel}</p>
            </div>
          </div>
          <div className="grid gap-1.5" data-testid="account-language">
            <p className="text-xs font-medium text-muted-foreground">{t("chrome.language")}</p>
            <LocaleSwitch />
          </div>
          <div className="grid gap-1.5" data-testid="account-palette">
            <p className="text-xs font-medium text-muted-foreground">{t("chrome.palette")}</p>
            <PaletteChoices />
          </div>
          <form action={logout}>
            <Button type="submit" variant="secondary">
              {logoutLabel}
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
