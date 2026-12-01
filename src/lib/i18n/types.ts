export type Locale = "ar" | "fr";

export type Dictionary = {
  [key: string]: string | Dictionary;
};
