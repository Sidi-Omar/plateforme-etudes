"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteAccountView, renameAccountView, resetViewPreference, saveNamedView, saveViewPreference, shareAccountView } from "@/server/view-actions";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ColumnChoices({
  screen,
  columns,
  visible,
  sortKey,
  sortDir,
  filters,
  pageSize,
  resetLabel,
}: {
  screen: string;
  columns: { id: string; label: string }[];
  visible: string[];
  sortKey: string | null;
  sortDir: "asc" | "desc" | null;
  filters: Record<string, string>;
  pageSize: number;
  resetLabel: string;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(visible);
  const [pending, startTransition] = useTransition();

  function save(next: string[]) {
    const columnsNext = next.length > 0 ? next : columns.slice(0, 1).map((column) => column.id);
    setShown(columnsNext);
    const form = new FormData();
    form.set("screen", screen);
    form.set("path", "/account");
    form.set("columns", columnsNext.join(","));
    form.set("sort_key", sortKey ?? "");
    form.set("sort_dir", sortDir ?? "asc");
    form.set("filters", JSON.stringify(filters));
    form.set("page_size", String(pageSize));
    startTransition(async () => {
      await saveViewPreference(form);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-3">
      <fieldset className="flex flex-wrap gap-3" disabled={pending}>
        {columns.map((column) => (
          <label key={column.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={shown.includes(column.id)}
              onChange={() => save(shown.includes(column.id) ? shown.filter((id) => id !== column.id) : [...shown, column.id])}
            />
            {column.label}
          </label>
        ))}
      </fieldset>
      <form action={resetViewPreference}>
        <input type="hidden" name="screen" value={screen} />
        <input type="hidden" name="path" value="/account" />
        <Button type="submit" variant="secondary">
          {resetLabel}
        </Button>
      </form>
    </div>
  );
}

export function SavedViewEditor({
  screen,
  views,
  canShare,
  columns,
  sortKey,
  sortDir,
  filters,
  labels,
}: {
  screen: string;
  views: { id: string; name: string; shared: boolean; own: boolean }[];
  canShare: boolean;
  columns: string[];
  sortKey: string | null;
  sortDir: "asc" | "desc" | null;
  filters: Record<string, string>;
  labels: { name: string; save: string; rename: string; remove: string; share: string; empty: string; current: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const own = views.filter((view) => view.own);

  return (
    <div className="grid gap-3">
      {own.length === 0 ? <p className="text-sm text-muted-foreground">{labels.empty}</p> : null}
      {own.map((view) => (
        <div key={view.id} className="grid gap-2 rounded-lg bg-background p-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <form action={renameAccountView} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={view.id} />
            <label className="grid gap-1 text-sm">
              <span>{labels.name}</span>
              <Input name="name" defaultValue={view.name} required maxLength={80} />
            </label>
            <Button type="submit" variant="secondary">
              {labels.rename}
            </Button>
          </form>
          <form action={deleteAccountView}>
            <input type="hidden" name="id" value={view.id} />
            <Button type="submit" variant="destructive">
              {labels.remove}
            </Button>
          </form>
          {canShare ? (
            <form action={shareAccountView} className="sm:col-span-2">
              <input type="hidden" name="id" value={view.id} />
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="shared"
                  defaultChecked={view.shared}
                  onChange={(event) => {
                    const form = new FormData();
                    form.set("id", view.id);
                    if (event.target.checked) form.set("shared", "on");
                    startTransition(async () => {
                      await shareAccountView(form);
                      router.refresh();
                    });
                  }}
                />
                {labels.share}
              </label>
            </form>
          ) : null}
        </div>
      ))}
      <form
        action={saveNamedView}
        className="flex flex-wrap items-end gap-2"
        onSubmit={() => startTransition(() => router.refresh())}
      >
        <input type="hidden" name="screen" value={screen} />
        <input type="hidden" name="path" value="/account" />
        <input type="hidden" name="columns" value={columns.join(",")} />
        <input type="hidden" name="sort_key" value={sortKey ?? ""} />
        <input type="hidden" name="sort_dir" value={sortDir ?? "asc"} />
        <input type="hidden" name="filters" value={JSON.stringify(filters)} />
        <input type="hidden" name="page_size" value="25" />
        <label className="grid gap-1 text-sm">
          <span>{labels.current}</span>
          <Input name="name" required maxLength={80} />
        </label>
        {canShare ? (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="shared" />
            {labels.share}
          </label>
        ) : null}
        <Button type="submit" variant="secondary" disabled={pending}>
          {labels.save}
        </Button>
      </form>
    </div>
  );
}
