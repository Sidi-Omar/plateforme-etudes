"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveDashboardLayout } from "@/server/view-actions";
import { Button } from "./ui/button";

export function DashboardToolbar({
  blocks,
  labels,
  upLabel,
  downLabel,
}: {
  blocks: { id: string; visible: boolean }[];
  labels: Record<string, string>;
  upLabel: string;
  downLabel: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(blocks);
  const [pending, startTransition] = useTransition();

  function save(next: { id: string; visible: boolean }[]) {
    setItems(next);
    const form = new FormData();
    form.set("blocks", JSON.stringify(next));
    startTransition(async () => {
      await saveDashboardLayout(form);
      router.refresh();
    });
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    save(next);
  }

  return (
    <fieldset className="mb-6 flex flex-wrap gap-2 card-edu p-3" disabled={pending}>
      {items.map((block, index) => (
        <div key={block.id} className="flex items-center gap-1 rounded-full border border-border px-2 py-1 text-sm">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={block.visible}
              onChange={() => save(items.map((item) => (item.id === block.id ? { ...item, visible: !item.visible } : item)))}
            />
            {labels[block.id] ?? block.id}
          </label>
          <Button type="button" variant="secondary" onClick={() => move(index, -1)} aria-label={upLabel}>
            ↑
          </Button>
          <Button type="button" variant="secondary" onClick={() => move(index, 1)} aria-label={downLabel}>
            ↓
          </Button>
        </div>
      ))}
    </fieldset>
  );
}
