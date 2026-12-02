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

const APP_HISTORY_KEY = "app-history-stack";

export type HistoryStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/** Keep an in-tab stack of app pathnames so Back can tell an in-app previous page from an external referrer. */
export function recordAppPath(pathname: string, store: HistoryStore): string[] {
  let stack: string[] = [];
  try {
    const raw = store.getItem(APP_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) stack = parsed.filter((item) => typeof item === "string");
  } catch {
    stack = [];
  }
  const index = stack.lastIndexOf(pathname);
  stack = index >= 0 ? stack.slice(0, index + 1) : [...stack, pathname].slice(-50);
  store.setItem(APP_HISTORY_KEY, JSON.stringify(stack));
  return stack;
}

export function hasInAppPrevious(stack: string[]): boolean {
  return stack.length > 1;
}

/**
 * Use history.back() only when this tab already visited another app page.
 * An empty or other-origin referrer, or no in-app previous page, must not leave the app.
 */
export function shouldUseHistoryBack({ inAppPrevious }: { referrer: string; origin: string; inAppPrevious: boolean }): boolean {
  return inAppPrevious;
}


export { APP_HISTORY_KEY };
