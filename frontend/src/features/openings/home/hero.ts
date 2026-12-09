export type HomeHero = 'first' | 'games' | 'review' | 'work' | 'done';

/**
 * La carte mise en avant sur Home : la plus urgente des tâches non vides (README « Screen 2 — Home »). Une
 * ouverture faible déjà travaillée ne compte pas : elle ne prend jamais la carte à une tâche qui reste.
 */
export function homeHero({ firstDay, gamesToSettle, errorsToSee, linesDue, weakToWork }: {
  firstDay: boolean;
  gamesToSettle: number;
  /** Les erreurs décisives des nouvelles parties, pas encore regardées. */
  errorsToSee: number;
  linesDue: number;
  weakToWork: number;
}): HomeHero {
  if (firstDay && weakToWork) return 'first';
  if (gamesToSettle || errorsToSee) return 'games';
  if (linesDue) return 'review';
  if (weakToWork) return 'work';
  return 'done';
}

const errorCount = (count: number) => `${count} decisive ${count === 1 ? 'error' : 'errors'}`;

/**
 * Le bouton de la carte des nouvelles parties compte ce que le Check montrera : les décisions à trancher puis les
 * erreurs décisives. Jamais les parties du jour : dix parties de blitz peuvent ne laisser qu'une décision.
 */
export function checkLabel({ toSettle, errors }: { toSettle: number; errors: number }): string {
  if (!errors) return `Check ${toSettle} to settle`;
  if (!toSettle) return `Check ${errorCount(errors)}`;
  return `Check ${toSettle} to settle · ${errorCount(errors)}`;
}
