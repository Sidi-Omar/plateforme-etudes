"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RowActions, type RowIcon } from "./row-actions";
import { useI18n } from "@/lib/i18n/provider";
import { saveViewPreference } from "@/server/view-actions";
import type { SavedView } from "@/lib/views";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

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
      <span className="relative h-2 w-20 shrink-0 overflow-hidden rounded-full bg-[#E7EDF3] sm:w-24" aria-hidden>
        <span className="absolute inset-y-0 start-0 rounded-full bg-[#1F8F7E]" style={{ width: `${pct}%` }} />
      </span>
      <span className="text-[13px] font-semibold whitespace-nowrap text-[#1F3A5F]" dir="ltr">
        {done}/{total}
      </span>
    </span>
  );
}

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
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [sort, setSort] = useState<{ key: string | null; dir: "asc" | "desc" | null }>({ key: sortKey, dir: sortDir });
  const [activeFilters, setActiveFilters] = useState(filterValues);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(pageSize);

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
      router.refresh();
    });
  }

  const filtered = rows.filter((row) => {
    const needle = query.trim().toLowerCase();
    for (const [key, value] of Object.entries(activeFilters)) {
      if (!value || value === "all") continue;
      const raw = row.match?.[key] ?? row.cells[key] ?? "";
      if (raw !== value && !raw.split(",").includes(value)) return false;
    }
    if (!needle) return true;
    return Object.values(row.cells).join(" ").toLowerCase().includes(needle);
  });
  const sorted = !sort.key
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

  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const current = Math.min(page, pages - 1);
  const slice = sorted.slice(current * size, current * size + size);
  const chosen = columns.filter((column) => visible.includes(column.id));
  const labels = Object.fromEntries(columns.map((column) => [column.id, column.label]));

  function onSort(id: string) {
    const dir = sort.key === id && sort.dir !== "desc" ? "desc" : "asc";
    setSort({ key: id, dir });
    persist({ columns: visible, sortKey: id, sortDir: dir, filters: activeFilters, pageSize: size });
  }

  function onSortPick(id: string, dir: "asc" | "desc") {
    setSort({ key: id || null, dir: id ? dir : null });
    persist({ columns: visible, sortKey: id || null, sortDir: id ? dir : null, filters: activeFilters, pageSize: size });
  }

  function onFilter(id: string, value: string) {
    const next = { ...activeFilters, [id]: value };
    if (!value || value === "all") delete next[id];
    setActiveFilters(next);
    setPage(0);
    persist({ columns: visible, sortKey: sort.key, sortDir: sort.dir, filters: next, pageSize: size });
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
  }

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
          placeholder={t("common.search")}
          className="lg:max-w-xs lg:flex-1"
        />
        {filters.map((filter) => (
          <label key={filter.id} className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{filter.label}</span>
            <select
              className="min-h-11 rounded-md border border-input bg-card px-2"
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
          <div className="flex items-center gap-2 text-sm" data-testid="sort-controls">
            <label className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none">
              <span className="shrink-0 text-muted-foreground">{t("view.sortBy")}</span>
              <select
                className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-2"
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
              </select>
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
          <select
            className="min-h-11 rounded-md border border-input bg-card px-2 text-sm"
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
          </select>
        ) : null}
      </div>
      {sorted.length === 0 ? (
        <p className="surface card-edu text-sm text-muted-foreground" role="status">
          {t("view.empty")}
        </p>
      ) : null}
      <div className="grid gap-2 md:hidden">
        {slice.map((row) => (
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
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-[#1F3A5F] text-start text-white">
              {chosen.map((column) => (
                <th key={column.id} className="px-2 py-2 font-medium">
                  <button type="button" className="inline-flex min-h-11 items-center gap-1 text-white" onClick={() => onSort(column.id)}>
                    {column.label}
                    {sort.key === column.id ? (sort.dir === "desc" ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
              {slice.some((row) => row.icons?.length || row.action) ? <th className="px-2 py-2 font-medium">{t("common.actions")}</th> : null}
            </tr>
          </thead>
          <tbody>
            {slice.map((row) => (
              <tr key={row.id} className="border-b border-s-[3px] border-border border-s-transparent hover:border-s-[#2A9D8F] hover:bg-[#E6F4F2]">
                {chosen.map((column) => (
                  <td key={column.id} className="px-2 py-2">
                    {column.id === "name" ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#E7EDF3] text-xs font-semibold text-[#1F3A5F]">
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
                  </td>
                ))}
                {row.icons?.length || row.action ? (
                  <td className="px-2 py-2">
                    <span className="inline-flex items-center gap-1">
                      {row.icons?.length ? <RowActions icons={row.icons} /> : null}
                      {row.action ? (
                        <Link href={row.action.href} className="inline-flex min-h-9 items-center text-primary">
                          {row.action.label}
                        </Link>
                      ) : null}
                    </span>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground">
          {t("view.total", { n: sorted.length })} · {t("view.page", { page: current + 1, pages })}
        </p>
        <div className="flex items-center gap-2">
          <select
            className="min-h-11 rounded-md border border-input bg-card px-2"
            aria-label={t("view.page", { page: current + 1, pages })}
            value={size}
            onChange={(event) => {
              const next = Number(event.target.value);
              setSize(next);
              setPage(0);
              persist({ columns: visible, sortKey: sort.key, sortDir: sort.dir, filters: activeFilters, pageSize: next });
            }}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <Button type="button" variant="secondary" disabled={current === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>
            {t("view.prev")}
          </Button>
          <Button type="button" variant="secondary" disabled={current >= pages - 1} onClick={() => setPage((value) => value + 1)}>
            {t("view.next")}
          </Button>
        </div>
      </div>
    </div>
  );
}
