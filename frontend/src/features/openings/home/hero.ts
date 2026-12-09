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

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Le bouton de la carte des nouvelles parties compte ce que le Check montrera : les positions à trancher puis les
 * erreurs décisives. Jamais les parties du jour : dix parties de blitz peuvent ne laisser qu'une position.
 */
export function checkLabel({ toSettle, errors }: { toSettle: number; errors: number }): string {
  if (!errors) return `Check ${plural(toSettle, 'position')}`;
  if (!toSettle) return `Check ${plural(errors, 'decisive error')}`;
  return `Check ${plural(toSettle, 'position')} · ${plural(errors, 'error')}`;
}
