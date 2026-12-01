"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Receipt,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { logout } from "@/server/actions";
import { AboutDialog } from "./about-dialog";
import { NavLink } from "./nav-link";
import { LocaleSwitch } from "./locale-switch";
import { CenterMark } from "./center-mark";
import { PlatformMark } from "./platform-mark";
import { roleStyle } from "@/lib/person";
import type { Profile } from "@/lib/types";
import { Button } from "./ui/button";
import { NavBack } from "./nav-back";

const ICONS: Record<string, typeof LayoutDashboard> = {
  "/": LayoutDashboard,
  "/learners": GraduationCap,
  "/groups": Users,
  "/sessions": CalendarDays,
  "/teachers": Users,
  "/exams": ClipboardList,
  "/follow": BookOpen,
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

  function toggleCollapsed() {
    setCollapsed((value) => {
      window.localStorage.setItem("sidebar-collapsed", value ? "0" : "1");
      return !value;
    });
  }

  const parts = pathname.split("/").filter(Boolean);
  const section = parts[0] ? links.find((link) => link.href === `/${parts[0]}`) : undefined;
  const crumbs = [{ href: "/", label: homeLabel }];
  if (section && section.href !== "/") crumbs.push(section);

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
    <div className="app-viewport flex h-dvh min-h-0 flex-1">
      <aside
        className={`sidebar no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-[#1F3A5F] px-2 py-4 text-[#E2E8F0] md:flex ${collapsed ? "w-[4.5rem]" : "w-64"}`}
      >
        <Link href="/" className="mb-4 flex items-center gap-3 px-2">
          {platformMark ? <PlatformMark className="h-10 w-10 shrink-0" /> : <CenterMark name={center} src={markSrc} />}
          {collapsed ? null : <span className="block min-w-0 truncate font-semibold text-[#E2E8F0]">{platformMark ? platform : center}</span>}
        </Link>
        <nav className="grid gap-1 overflow-y-auto" aria-label={menuLabel}>
          {nav(collapsed)}
        </nav>
        <div className="mt-auto grid gap-3 pt-4">
          <p className={`flex items-center gap-2 px-2 text-xs text-[#E2E8F0] ${collapsed ? "sr-only" : ""}`}>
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
        <header data-testid="app-header" className="no-print flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t-4 border-b border-t-[#1F3A5F] border-b-[#E2E8F0] bg-white px-3 py-2 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto">
            <Button type="button" variant="secondary" className="shrink-0 md:hidden" onClick={() => setDrawer(true)} aria-label={menuLabel}>
              <Menu className="size-4" aria-hidden />
              <span className="sr-only">{menuLabel}</span>
            </Button>
            {platformMark ? <PlatformMark className="size-10 shrink-0 sm:size-[52px]" /> : <CenterMark name={center} src={markSrc} className="size-10 sm:size-[52px]" />}
            <span className="hidden h-10 w-px shrink-0 bg-[#E2E8F0] sm:block" aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-base leading-snug font-bold text-[#1F3A5F] sm:text-xl">{center}</p>
              {motto ? <p className="truncate text-[13px] text-[#5B6573]">{motto}</p> : null}
            </div>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0" data-testid="header-tools">
            <LocaleSwitch />
            <AccountMenu who={who} person={person} accountLabel={accountLabel} accountHref={accountHref} logoutLabel={logoutLabel} />
          </div>
        </header>
        {pathname === "/sessions/learner" ? null : (
        <nav aria-label={crumbLabel} className="no-print flex shrink-0 flex-wrap items-center gap-1 border-b border-border/60 px-4 py-2 text-sm text-muted-foreground">
          {crumbs.map((crumb, index) => (
            <span key={crumb.href} className="inline-flex items-center gap-1">
              {index > 0 ? <span aria-hidden>/</span> : null}
              <Link href={crumb.href} className="underline-offset-2 hover:underline">
                {crumb.label}
              </Link>
            </span>
          ))}
          <Suspense fallback={null}>
            <NavBack backLabel={backLabel} parentLabel={parentLabel} />
          </Suspense>
        </nav>
        )}
        <main className="app-scroll min-h-0 flex-1 overflow-auto px-4 py-4">{children}</main>
      </div>
      {drawer ? (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button type="button" className="absolute inset-0 bg-foreground/40" aria-label={menuLabel} onClick={() => setDrawer(false)} />
          <aside className="sidebar absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col gap-3 bg-[#1F3A5F] p-4 text-[#E2E8F0] shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-3 font-semibold">
                {platformMark ? <PlatformMark className="h-10 w-10 shrink-0" /> : <CenterMark name={center} src={markSrc} />}
                <span className="truncate">{platformMark ? platform : center}</span>
              </span>
              <Button type="button" variant="secondary" onClick={() => setDrawer(false)} aria-label={menuLabel}>
                <X className="size-4" aria-hidden />
                {menuLabel}
              </Button>
            </div>
            <nav className="grid gap-1 overflow-y-auto">{nav(false)}</nav>
            <p className="mt-auto flex items-center gap-2 px-2 pt-2 text-xs text-[#E2E8F0]">
              <AboutDialog version={versionNumber} versionLabel={version} versionDate={versionDate} center={center} markSrc={markSrc}>
                {platformMark ? null : <PlatformMark className="size-5" />}
              </AboutDialog>
            </p>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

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
  const [open, setOpen] = useState(false);
  const style = roleStyle(person.role);
  return (
    <div className="relative">
      <button
        type="button"
        className="flex min-h-11 items-center gap-2.5 rounded-2xl border border-[#D5DCE6] bg-white px-3 py-1 text-start text-[#1F3A5F] transition-colors hover:border-[#2A9D8F]"
        aria-label={who}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="account-card"
        data-role={person.role}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-sm font-semibold break-words" data-testid="account-name">{person.name}</span>
          <span className={`mt-0.5 w-fit rounded-full px-2 py-px text-[11px] font-medium ${style.badge}`} data-testid="account-role">{person.roleLabel}</span>
        </span>
      </button>
      {open ? (
        // 1.2.3: on a phone the card sits at the start of the row, so the menu opens toward the screen (Sortir stays visible).
        <div role="menu" data-testid="account-menu" className="absolute start-0 z-30 mt-1 grid min-w-60 gap-3 rounded-lg bg-card p-3 shadow-md sm:start-auto sm:end-0">
          <div className="flex items-center gap-3">
            <div className="min-w-0">
              <p className="font-semibold break-words text-[#1F3A5F]">{person.name}</p>
              <p className={`mt-0.5 w-fit rounded-full px-2 py-px text-xs font-medium ${style.badge}`}>{person.roleLabel}</p>
            </div>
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
