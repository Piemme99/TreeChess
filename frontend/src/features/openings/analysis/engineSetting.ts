/**
 * Le réglage fixe de l'analyse des parties : le même pour toutes, sur tous les appareils, pour que leurs verdicts se
 * comparent. Changer de réglage change le nom : les analyses gardées sous l'ancien sont refaites.
 */
export const ANALYSIS_ENGINE = { name: 'sf18-lite/n120k-t1', nodes: 120_000 } as const;
