/**
 * 1.4.2 (audit, rapidité): light cache of stable per-centre data (grades scale, level tiers and settings,
 * evaluation kinds). Pure helpers, unit-tested.
 */

/** One tag per centre: every save of grades / tiers / level settings / kinds revalidates it. */
export function pedagogyTag(centerId: string) {
  return `center:${centerId}:pedagogy`;
}

/** Cache entry key: always carries the centre id, so two centres never share an entry. */
export function pedagogyKey(name: string, centerId: string) {
  return ["pe-stable-v1", name, centerId];
}

/**
 * Same rule as the RLS select policies of evaluation_grades, level_tiers, level_settings and
 * evaluation_kind_settings: super-admin, or a profile of that very centre. Anything else reads without cache
 * (through RLS), so the cache can never show a centre's data to another centre.
 */
export function canReadCenter(profile: { role: string; establishmentId: string | null }, centerId: string | null | undefined) {
  if (!centerId) return false;
  return profile.role === "super_admin" || profile.establishmentId === centerId;
}

/** Safety net only: a save revalidates at once; an edit made outside the app is picked up within 5 minutes. */
export const PEDAGOGY_REVALIDATE_SECONDS = 300;
