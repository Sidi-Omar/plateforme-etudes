/** Set after a logo upload or removal so every logo <img> gets a new URL and the browser shows the new file at once. */
export const LOGO_VERSION_COOKIE = "logo_v";

export function logoUrl(establishmentId: string, version: string | null | undefined): string {
  return version ? `/logo/${establishmentId}?v=${encodeURIComponent(version)}` : `/logo/${establishmentId}`;
}
