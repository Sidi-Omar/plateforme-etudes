import data from "./reference.json";

export type Surah = {
  number: number;
  nameAr: string;
  nameFr: string;
  ayahCount: number;
};

export type Hizb = {
  number: number;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
};

/** Pedagogical pack shipped with the Quran module. Swap the JSON to support another riwayah. */
export const QURAN_RIWAYAH = data.riwayah;
export const QURAN_REFERENCE_NOTE = data.note;
export const SURAHS: Surah[] = data.surahs;
export const HIZBS: Hizb[] = data.hizbs;
export const AYAHS_IN_MUSHAF = SURAHS.reduce((sum, surah) => sum + surah.ayahCount, 0);

export function surahByNumber(number: number): Surah | undefined {
  return SURAHS[number - 1];
}
