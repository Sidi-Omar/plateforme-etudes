/** One level up: a file returns to its list, an edit screen returns to the file. */
export function parentPath(pathname: string): string {
  const parts = pathname.split("?")[0].split("/").filter(Boolean);
  if (parts.length <= 1) return "/";
  parts.pop();
  return `/${parts.join("/")}`;
}

/** A tab returns to the same page without the tab. Otherwise, one level up. */
export function parentHref(pathname: string, tab: string | null): string {
  if (tab) return pathname;
  return parentPath(pathname);
}
