/** 1.3.0: colour palettes of the chrome. The tokens live in globals.css under [data-palette="…"]. */
export const PALETTES = ["blue", "graphite", "rose", "green", "sand", "violet"] as const;
export type Palette = (typeof PALETTES)[number];
export const PALETTE_KEY = "palette";

export function isPalette(value: string | null | undefined): value is Palette {
  return !!value && (PALETTES as readonly string[]).includes(value);
}

/** Runs before paint (root layout) so a stored palette never flashes the default one. */
export const PALETTE_BOOT_SCRIPT = `try{var p=localStorage.getItem(${JSON.stringify(PALETTE_KEY)});if(${JSON.stringify(PALETTES)}.indexOf(p)>-1)document.documentElement.dataset.palette=p}catch(e){}`;
