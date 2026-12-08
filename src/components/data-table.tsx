"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RowActions, type RowIcon } from "./row-actions";
import { useI18n } from "@/lib/i18n/provider";
import { saveViewPreference } from "@/server/view-actions";
import type { SavedView } from "@/lib/views";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type TableColumn = { id: string; label: string };
export type TableFilter = { id: string; label: string; options: { value: string; label: string }[] };
export type TableRow = {
  id: string;
  href?: string;
  cells: Record<string, string>;
  match?: Record<string, string>;
  action?: { href: string; label: string };
  icons?: RowIcon[];
  /** 1.2.4a: value used to sort a column when the shown text does not sort well (level, progress). */
  sortValues?: Record<string, string>;
  /** 1.2.4a: the « progress » column draws a small bar: hizbs acquired out of 60. */
  progress?: { done: number; total: number; label: string };
};

/** 1.2.4a: small bar « 12/60 » used by the learners list. */
export function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
  return (
    <span className="inline-flex min-w-0 items-center gap-2 align-middle" data-testid="learner-progress" title={label} aria-label={label}>
      <span className="relative h-2 w-20 shrink-0 overflow-hidden rounded-full bg-primary/15 sm:w-24" aria-hidden>
        <span className="absolute inset-y-0 start-0 rounded-full bg-success" style={{ width: `${pct}%` }} />
      </span>
      <span className="text-[13px] font-semibold whitespace-nowrap text-primary" dir="ltr">
        {done}/{total}
      </span>
    </span>
  );
}

const COMPACT_FIELD = "flex h-9 min-w-0 flex-1 items-center gap-1 rounded-md border border-input bg-card ps-2";
const COMPACT_SELECT = "h-full min-w-0 flex-1 truncate cursor-pointer bg-transparent pe-1 text-xs font-medium text-foreground outline-none";

export function DataTable({
  screen,
  path,
  columns,
  rows,
  visible,
  sortKey,
  sortDir,
  filters,
  filterValues,
  pageSize,
  views,
  sortOptions,
  server,
  compact = false,
  toolbar,
  chips,
  summary,
  compactCard,
}: {
  screen: string;
  path: string;
  columns: TableColumn[];
  rows: TableRow[];
  visible: string[];
  sortKey: string | null;
  sortDir: "asc" | "desc" | null;
  filters: TableFilter[];
  filterValues: Record<string, string>;
  pageSize: number;
  views: SavedView[];
  /** 1.2.4a: when given, a « Trier par » select and an up/down button, on phones too. */
  sortOptions?: TableColumn[];
  /**
   * 1.4.2: server-side pagination. `rows` is then only the current page, already filtered and sorted in SQL;
   * search, filters, sort, page size and page are written to the URL (q, status, group, sort, dir, size, page).
   */
  server?: { total: number; page: number; query: string };
  /** Compact phone layout (learners): one-line toolbar, 2-line cards, circle chips as filter. */
  compact?: boolean;
  /** Buttons shown on the same line as the search field (compact layout). */
  toolbar?: ReactNode;
  /** Chips that drive one of the filters (compact layout), with a « all » chip first and an optional label before them. */
  chips?: { filterId: string; label?: string; allLabel: string; allCount: number; options: { value: string; label: string; count: number }[] };
  /** Compact layout: block shown between the tools line and the chips (key figures). */
  summary?: ReactNode;
  /** Compact card, line 2: `sub` cell at the start, `meta` cell at the end when the row has no progress bar. */
  compactCard?: { sub?: string; meta?: string };
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [sort, setSort] = useState<{ key: string | null; dir: "asc" | "desc" | null }>({ key: sortKey, dir: sortDir });
  const [activeFilters, setActiveFilters] = useState(filterValues);
  const [query, setQuery] = useState(server?.query ?? "");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(pageSize);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  /** 1.4.2: server mode: move to the URL that describes the requested page. */
  function navigate(next: {
    q?: string;
    filters?: Record<string, string>;
    sortKey?: string | null;
    sortDir?: "asc" | "desc" | null;
    size?: number;
    page?: number;
  }) {
    const params = new URLSearchParams();
    const q = next.q ?? query;
    if (q.trim()) params.set("q", q.trim());
    const nextFilters = next.filters ?? activeFilters;
    for (const filter of filters) params.set(filter.id, nextFilters[filter.id] || "all");
    const key = next.sortKey === undefined ? sort.key : next.sortKey;
    const dir = next.sortDir === undefined ? sort.dir : next.sortDir;
    params.set("sort", key ?? "");
    if (key) params.set("dir", dir === "desc" ? "desc" : "asc");
    params.set("size", String(next.size ?? size));
    params.set("page", String((next.page ?? 0) + 1));
    startTransition(() => {
      router.replace(`${path}?${params.toString()}`, { scroll: false });
    });
  }

  function persist(next: {
    columns: string[];
    sortKey: string | null;
    sortDir: "asc" | "desc" | null;
    filters: Record<string, string>;
    pageSize: number;
  }) {
    const form = new FormData();
    form.set("screen", screen);
    form.set("path", path);
    form.set("columns", next.columns.join(","));
    form.set("sort_key", next.sortKey ?? "");
    form.set("sort_dir", next.sortDir ?? "asc");
    form.set("filters", JSON.stringify(next.filters));
    form.set("page_size", String(next.pageSize));
    startTransition(async () => {
      await saveViewPreference(form);
      // In server mode the URL change already renders the new page.
      if (!server) router.refresh();
    });
  }

  const filtered = server ? rows : rows.filter((row) => {
    const needle = query.trim().toLowerCase();
    for (const [key, value] of Object.entries(activeFilters)) {
      if (!value || value === "all") continue;
      const raw = row.match?.[key] ?? row.cells[key] ?? "";
      if (raw !== value && !raw.split(",").includes(value)) return false;
    }
    if (!needle) return true;
    return Object.values(row.cells).join(" ").toLowerCase().includes(needle);
  });
  const sorted = server || !sort.key
    ? filtered
    : [...filtered].sort((a, b) => {
        const key = sort.key as string;
        const dir = sort.dir === "desc" ? -1 : 1;
        const left = a.sortValues?.[key] ?? a.cells[key] ?? "";
        const right = b.sortValues?.[key] ?? b.cells[key] ?? "";
        const numbers = left !== "" && right !== "" && !Number.isNaN(Number(left)) && !Number.isNaN(Number(right));
        if (numbers) return (Number(left) - Number(right)) * dir;
        return left.localeCompare(right, undefined, { numeric: true }) * dir;
      });

  const total = server ? server.total : sorted.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = server ? Math.min(server.page, pages - 1) : Math.min(page, pages - 1);
  const slice = server ? sorted : sorted.slice(current * size, current * size + size);

  function goTo(next: number) {
    if (server) navigate({ page: next });
    else setPage(next);
  }
  const chosen = columns.filter((column) => visible.includes(column.id));
  const labels = Object.fromEntries(columns.map((column) => [column.id, column.label]));

  function onSort(id: string) {
    const dir = sort.key === id && sort.dir !== "desc" ? "desc" : "asc";
    setSort({ key: id, dir });
    persist({ columns: visible, sortKey: id, sortDir: dir, filters: activeFilters, pageSize: size });
    if (server) navigate({ sortKey: id, sortDir: dir });
  }

  function onSortPick(id: string, dir: "asc" | "desc") {
    setSort({ key: id || null, dir: id ? dir : null });
    persist({ columns: visible, sortKey: id || null, sortDir: id ? dir : null, filters: activeFilters, pageSize: size });
    if (server) navigate({ sortKey: id || null, sortDir: id ? dir : null });
  }

  function onFilter(id: string, value: string) {
    const next = { ...activeFilters, [id]: value };
    if (!value || value === "all") delete next[id];
    setActiveFilters(next);
    setPage(0);
    persist({ columns: visible, sortKey: sort.key, sortDir: sort.dir, filters: next, pageSize: size });
    if (server) navigate({ filters: next });
  }

  function applyView(view: SavedView) {
    setSort({ key: view.sortKey, dir: view.sortDir });
    setActiveFilters(view.filters);
    setPage(0);
    persist({
      columns: view.columns,
      sortKey: view.sortKey,
      sortDir: view.sortDir,
      filters: view.filters,
      pageSize: size,
    });
    if (server) navigate({ filters: view.filters, sortKey: view.sortKey, sortDir: view.sortDir });
  }

  return (
    <div>
      <div className={compact ? "mb-2 flex flex-wrap items-center gap-2" : "mb-3 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center"}>
        <div className={compact ? "flex w-full items-center gap-1.5" : "contents"}>
        <Input
          value={query}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            setPage(0);
            if (server) {
              if (searchTimer.current) clearTimeout(searchTimer.current);
              searchTimer.current = setTimeout(() => navigate({ q: value }), 300);
            }
          }}
          placeholder={t("common.search")}
          className={compact ? "h-10 min-h-10 min-w-0 flex-1" : "lg:max-w-xs lg:flex-1"}
        />
        {compact ? toolbar : null}
        </div>
        {/* 1.6.8: order of the mockup: tools, summary, circle chips, then status / sort. */}
        {compact ? summary : null}
        {compact && chips ? (
          <div className="mb-1 flex w-full flex-wrap items-center gap-1.5" data-testid="circle-chips" role="group" aria-label={chips.label}>
            {chips.label ? <span className="shrink-0 text-xs text-muted-foreground">{chips.label}</span> : null}
            {[{ value: "all", label: chips.allLabel, count: chips.allCount }, ...chips.options].map((chip) => {
              const on = (activeFilters[chips.filterId] ?? "all") === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onFilter(chips.filterId, chip.value)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`}
                >
                  <span className="whitespace-nowrap">{chip.label}</span>
                  <span className={`rounded-full px-1.5 text-xs font-bold ${on ? "bg-primary-foreground text-primary" : "bg-success/15 text-foreground"}`}>{chip.count}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        {compact && (sortOptions?.length || filters.some((filter) => !(chips && filter.id === chips.filterId))) ? (
          <div className="flex w-full items-center gap-1.5" data-testid="compact-filters">
            {filters
              .filter((filter) => !(chips && filter.id === chips.filterId))
              .map((filter) => (
                <label key={filter.id} className={COMPACT_FIELD}>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{filter.label}</span>
                  <select
                    className={COMPACT_SELECT}
                    value={activeFilters[filter.id] ?? "all"}
                    onChange={(event) => onFilter(filter.id, event.target.value)}
                  >
                    <option value="all">{t("common.all")}</option>
                    {filter.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            {sortOptions?.length ? (
              <>
                <label className={COMPACT_FIELD} data-testid="sort-controls">
                  <span className="shrink-0 text-[11px] text-muted-foreground">{t("view.sortShort")}</span>
                  <select
                    className={COMPACT_SELECT}
                    value={sort.key ?? ""}
                    data-testid="sort-key"
                    onChange={(event) => onSortPick(event.target.value, event.target.value === "progress" ? "desc" : "asc")}
                  >
                    <option value="">{t("view.sortNoneShort")}</option>
                    {sortOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-input bg-card text-base disabled:opacity-40"
                  disabled={!sort.key}
                  data-testid="sort-dir"
                  aria-label={sort.dir === "desc" ? t("view.sortDesc") : t("view.sortAsc")}
                  title={sort.dir === "desc" ? t("view.sortDesc") : t("view.sortAsc")}
                  onClick={() => sort.key && onSortPick(sort.key, sort.dir === "desc" ? "asc" : "desc")}
                >
                  <span aria-hidden>{sort.dir === "desc" ? "↓" : "↑"}</span>
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {(compact ? [] : filters).map((filter) => (
          <label key={filter.id} className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{filter.label}</span>
            <Select
              inline
              value={activeFilters[filter.id] ?? "all"}
              onChange={(event) => onFilter(filter.id, event.target.value)}
            >
              <option value="all">{t("common.all")}</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
        ))}
        {sortOptions?.length && !compact ? (
          <div className="flex items-center gap-2 text-sm" data-testid="sort-controls">
            <label className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none">
              <span className="shrink-0 text-muted-foreground">{t("view.sortBy")}</span>
              <Select
                className="min-w-0 flex-1"
                value={sort.key ?? ""}
                data-testid="sort-key"
                onChange={(event) => onSortPick(event.target.value, event.target.value === "progress" ? "desc" : "asc")}
              >
                <option value="">{t("view.sortNone")}</option>
                {sortOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <button
              type="button"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border border-input bg-card px-2 disabled:opacity-40"
              disabled={!sort.key}
              data-testid="sort-dir"
              aria-label={sort.dir === "desc" ? t("view.sortDesc") : t("view.sortAsc")}
              title={sort.dir === "desc" ? t("view.sortDesc") : t("view.sortAsc")}
              onClick={() => sort.key && onSortPick(sort.key, sort.dir === "desc" ? "asc" : "desc")}
            >
              <span aria-hidden>{sort.dir === "desc" ? "↓" : "↑"}</span>
            </button>
          </div>
        ) : null}
        {views.length > 0 ? (
          <Select
            inline className="text-sm"
            aria-label={t("view.saved")}
            defaultValue=""
            onChange={(event) => {
              const view = views.find((item) => item.id === event.target.value);
              if (view) applyView(view);
            }}
          >
            <option value="">{t("view.choose")}</option>
            {views.map((view) => (
              <option key={view.id} value={view.id}>
                {view.shared ? `${view.name} · ${t("view.shared")}` : view.name}
              </option>
            ))}
          </Select>
        ) : null}
      </div>
      {total === 0 ? (
        <p className="surface card-edu text-sm text-muted-foreground" role="status">
          {t("view.empty")}
        </p>
      ) : null}
      <div className={compact ? "grid gap-1.5 md:hidden" : "grid gap-2 md:hidden"}>
        {slice.map((row) => compact ? (
          <article key={row.id} className="flex overflow-hidden rounded-xl border border-primary/20 bg-card text-sm" data-testid={screen === "learners" ? "learner-card" : `${screen}-card`}>
            <span className="w-1.5 shrink-0 bg-primary" aria-hidden />
            <div className="min-w-0 flex-1 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary" aria-hidden>
                  {(row.cells.name ?? "").trim().slice(0, 1)}
                </span>
                {row.href ? (
                  <Link href={row.href} className="min-w-0 flex-1 truncate font-semibold text-foreground">{row.cells.name}</Link>
                ) : (
                  <span className="min-w-0 flex-1 truncate font-semibold">{row.cells.name}</span>
                )}
                {row.icons?.length ? <RowActions icons={row.icons} compact /> : null}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
                <span className="min-w-0 truncate">{row.cells[compactCard?.sub ?? "group"]}</span>
                {row.progress ? (
                  <ProgressBar {...row.progress} />
                ) : compactCard?.meta && row.cells[compactCard.meta] ? (
                  <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{row.cells[compactCard.meta]}</span>
                ) : null}
              </div>
            </div>
          </article>
        ) : (
          <article key={row.id} className="surface card-edu text-sm">
            {chosen.map((column) => (
              <p key={column.id}>
                <span className="text-muted-foreground">{labels[column.id]} : </span>
                {column.id === "progress" && row.progress ? (
                  <ProgressBar {...row.progress} />
                ) : row.href ? (
                  <Link href={row.href} className="font-medium text-primary">
                    {column.id === "status" ? <Badge>{row.cells[column.id]}</Badge> : row.cells[column.id]}
                  </Link>
                ) : column.id === "status" ? (
                  <Badge>{row.cells[column.id]}</Badge>
                ) : (
                  row.cells[column.id]
                )}
              </p>
            ))}
            {/* Req-09.1c: on a phone each card carries the same view / edit / delete actions as the table row. */}
            {row.icons?.length || row.action ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2" data-testid="card-actions">
                {row.action ? (
                  <Link href={row.action.href} className="inline-flex min-h-11 items-center text-primary">
                    {row.action.label}
                  </Link>
                ) : <span />}
                {row.icons?.length ? <RowActions icons={row.icons} /> : null}
              </div>
            ) : null}
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <Table className="w-full border-collapse text-sm">
          <TableHeader>
            <TableRow className="bg-primary text-start text-primary-foreground">
              {chosen.map((column) => (
                <TableHead key={column.id} className="px-2 py-2 font-medium">
                  <button type="button" className="inline-flex min-h-11 items-center gap-1 text-primary-foreground" onClick={() => onSort(column.id)}>
                    {column.label}
                    {sort.key === column.id ? (sort.dir === "desc" ? " ↓" : " ↑") : ""}
                  </button>
                </TableHead>
              ))}
              {slice.some((row) => row.icons?.length || row.action) ? <TableHead className="px-2 py-2 font-medium">{t("common.actions")}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {slice.map((row) => (
              <TableRow key={row.id} className="border-b border-s-[3px] border-border border-s-transparent hover:border-s-brand-accent hover:bg-accent">
                {chosen.map((column) => (
                  <TableCell key={column.id} className="px-2 py-2">
                    {column.id === "name" ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex size-8 items-center justify-center rounded-full bg-border text-xs font-semibold text-primary">
                          {(row.cells[column.id] ?? "").trim().slice(0, 1)}
                        </span>
                        {row.href ? <Link href={row.href} className="font-medium text-primary">{row.cells[column.id]}</Link> : row.cells[column.id]}
                      </span>
                    ) : column.id === "progress" && row.progress ? (
                      <ProgressBar {...row.progress} />
                    ) : column.id === "status" || column.id === "level" ? (
                      <Badge>{row.cells[column.id]}</Badge>
                    ) : row.href ? (
                      <Link href={row.href} className="font-medium text-primary">{row.cells[column.id]}</Link>
                    ) : (
                      row.cells[column.id]
                    )}
                  </TableCell>
                ))}
                {row.icons?.length || row.action ? (
                  <TableCell className="px-2 py-2">
                    <span className="inline-flex items-center gap-1">
                      {row.icons?.length ? <RowActions icons={row.icons} /> : null}
                      {row.action ? (
                        <Link href={row.action.href} className="inline-flex min-h-9 items-center text-primary">
                          {row.action.label}
                        </Link>
                      ) : null}
                    </span>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground">
          {t("view.total", { n: total })} · {t("view.page", { page: current + 1, pages })}
        </p>
        <div className="flex items-center gap-2">
          <Select
            inline
            aria-label={t("view.page", { page: current + 1, pages })}
            value={size}
            onChange={(event) => {
              const next = Number(event.target.value);
              setSize(next);
              setPage(0);
              persist({ columns: visible, sortKey: sort.key, sortDir: sort.dir, filters: activeFilters, pageSize: next });
              if (server) navigate({ size: next });
            }}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </Select>
          <Button type="button" variant="secondary" disabled={current === 0} onClick={() => goTo(Math.max(0, current - 1))}>
            {t("view.prev")}
          </Button>
          <Button type="button" variant="secondary" disabled={current >= pages - 1} onClick={() => goTo(current + 1)}>
            {t("view.next")}
          </Button>
        </div>
      </div>
    </div>
  );
}
