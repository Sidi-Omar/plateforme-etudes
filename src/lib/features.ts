/**
 * UI switches (1.0.13b). Hiding a feature here never touches the database: tables, data and
 * migrations stay. Set to true to show it again.
 */
export const FEATURES = {
  /** Tuteurs / parents: menu, page, learner form section, learner details, parent portal access. */
  guardians: false,
  /** Examens: "Saisir l’examen", the learner Examens tab, the /exams pages, the portal exams block. */
  exams: false,
} as const;
