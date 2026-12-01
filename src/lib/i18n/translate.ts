import type { Dictionary } from "./types";

export function makeT(dict: Dictionary) {
  return (key: string, vars?: Record<string, string | number>) => {
    const value = key.split(".").reduce<unknown>((current, part) => {
      if (current && typeof current === "object" && part in (current as Dictionary)) {
        return (current as Dictionary)[part];
      }
      return undefined;
    }, dict);
    if (typeof value !== "string") return key;
    if (!vars) return value;
    return value.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
  };
}

export type Translator = ReturnType<typeof makeT>;
