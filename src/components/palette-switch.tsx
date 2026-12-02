"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { useDismiss } from "@/lib/use-dismiss";
import { isPalette, PALETTE_KEY, PALETTES, type Palette } from "@/lib/palette";

const LABEL_KEYS: Record<Palette, string> = {
  blue: "chrome.paletteBlue",
  graphite: "chrome.paletteGraphite",
  rose: "chrome.paletteRose",
  green: "chrome.paletteGreen",
  sand: "chrome.paletteSand",
  violet: "chrome.paletteViolet",
};

/** Four squares drawn from the palette tokens; `palette` scopes them to another palette for a preview. */
function Swatch({ palette, className }: { palette?: Palette; className?: string }) {
  return (
    <span
      data-palette={palette}
      aria-hidden
      className={cn("grid size-5 shrink-0 grid-cols-2 overflow-hidden rounded-[5px] ring-1 ring-border", className)}
    >
      <span className="bg-primary" />
      <span className="bg-brand-accent" />
      <span className="bg-accent" />
      <span className="bg-muted" />
    </span>
  );
}

export function PaletteSwitch() {
  const { t } = useI18n();
  const [palette, setPalette] = useState<Palette>("blue");
  const [open, setOpen] = useState(false);
  const root = useDismiss(open, () => setOpen(false));

  useEffect(() => {
    const stored = window.localStorage.getItem(PALETTE_KEY);
    if (isPalette(stored)) setPalette(stored);
  }, []);

  function choose(value: Palette) {
    setPalette(value);
    document.documentElement.dataset.palette = value;
    try {
      window.localStorage.setItem(PALETTE_KEY, value);
    } catch {
      // Private mode: the choice simply lasts for this page.
    }
    setOpen(false);
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-muted"
        aria-label={t("chrome.palette")}
        title={t("chrome.palette")}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="palette-button"
        data-palette-current={palette}
        onClick={() => setOpen((value) => !value)}
      >
        <Swatch />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={t("chrome.palette")}
          data-testid="palette-menu"
          className="absolute end-0 z-30 mt-1 grid min-w-48 gap-0.5 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-md"
        >
          {PALETTES.map((value) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={palette === value}
              data-testid={`palette-${value}`}
              className="flex min-h-11 items-center gap-2.5 rounded-md px-2.5 text-start text-sm hover:bg-muted"
              onClick={() => choose(value)}
            >
              <Swatch palette={value} />
              <span className="flex-1">{t(LABEL_KEYS[value])}</span>
              {palette === value ? <Check className="size-4 text-primary" aria-hidden /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
