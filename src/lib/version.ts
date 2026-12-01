import packageJson from "../../package.json";

export const APP_VERSION = packageJson.version.replace(/-([a-z])$/, "$1");

/** 1.2.4a: date of this version, shown in « À propos ». */
export const APP_VERSION_DATE = "2026-11-25";
