/**
 * 1.2.1a — Un prof ne voit que les élèves de ses cercles (can_view_learner).
 * Quand il ajoute un élève sans choisir de cercle :
 *  - un seul cercle actif  => l'élève y est rattaché d'office ;
 *  - plusieurs cercles     => le formulaire présélectionne le premier (modifiable) ;
 *  - aucun cercle          => rien n'est imposé.
 */
export function resolveTeacherCircle(chosen: string | null | undefined, ownActiveCircleIds: string[]): string | null {
  const picked = (chosen ?? "").trim();
  if (picked) return picked;
  return ownActiveCircleIds.length === 1 ? ownActiveCircleIds[0] : null;
}

/** Cercle présélectionné dans le formulaire d'ajout du prof : son premier cercle, sinon aucun. */
export function defaultTeacherCircle(circles: { id: string }[]): string {
  return circles[0]?.id ?? "";
}
