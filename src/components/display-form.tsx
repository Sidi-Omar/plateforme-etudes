"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveDisplay } from "@/server/view-actions";

export function DisplayForm({
  textSize,
  density,
  circle,
  labels,
}: {
  textSize: string;
  density: string;
  circle: 8 | 16;
  labels: {
    title: string;
    text: string;
    normal: string;
    large: string;
    xlarge: string;
    density: string;
    comfortable: string;
    compact: string;
    circle: string;
    circleHint: string;
    circle8: string;
    circle16: string;
  };
}) {
  const router = useRouter();
  const [text, setText] = useState(textSize);
  const [dense, setDense] = useState(density);
  const [parts, setParts] = useState<8 | 16>(circle);
  const [pending, startTransition] = useTransition();

  function save(nextText: string, nextDensity: string, nextCircle: 8 | 16) {
    setText(nextText);
    setDense(nextDensity);
    setParts(nextCircle);
    const form = new FormData();
    form.set("text_size", nextText);
    form.set("density", nextDensity);
    form.set("circle_parts", String(nextCircle));
    startTransition(async () => {
      await saveDisplay(form);
      router.refresh();
    });
  }

  return (
    <form className="grid gap-2" aria-label={labels.title}>
      <p className="text-sm font-medium">{labels.title}</p>
      <label className="grid gap-1 text-sm">
        <span>{labels.text}</span>
        <select
          className="min-h-11 rounded-md border border-input bg-card px-2"
          value={text}
          disabled={pending}
          onChange={(event) => save(event.target.value, dense, parts)}
        >
          <option value="normal">{labels.normal}</option>
          <option value="large">{labels.large}</option>
          <option value="xlarge">{labels.xlarge}</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        <span>{labels.density}</span>
        <select
          className="min-h-11 rounded-md border border-input bg-card px-2"
          value={dense}
          disabled={pending}
          onChange={(event) => save(text, event.target.value, parts)}
        >
          <option value="comfortable">{labels.comfortable}</option>
          <option value="compact">{labels.compact}</option>
        </select>
      </label>
      <div className="grid gap-1 text-sm">
        <span>{labels.circle}</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={labels.circle}>
          {([8, 16] as const).map((value) => (
            <button
              key={value}
              type="button"
              disabled={pending}
              aria-pressed={parts === value}
              onClick={() => save(text, dense, value)}
              className={`min-h-11 rounded-md border px-2 ${parts === value ? "border-[#1F3A5F] bg-[#1F3A5F] text-white" : "border-border bg-card"}`}
            >
              {value === 8 ? labels.circle8 : labels.circle16}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{labels.circleHint}</span>
      </div>
    </form>
  );
}
