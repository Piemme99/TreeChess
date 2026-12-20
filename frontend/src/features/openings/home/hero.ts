export type HomeFocus = 'weak' | 'review' | 'done';

/**
 * La carte du haut de Home (DECISIONS.md, « Screen 2 — Home ») : le point faible qui coûte le plus, le cap de la semaine, même
 * les jours où de nouvelles parties attendent (elles ont leur bandeau). Sans point faible, la révision due.
 */
export function homeFocus({ weakPoints, linesDue }: { weakPoints: number; linesDue: number }): HomeFocus {
  if (weakPoints) return 'weak';
  if (linesDue) return 'review';
  return 'done';
}

/** Les nouvelles parties ont leur bandeau quand le Check a quelque chose à montrer : une décision ou une erreur décisive. */
export const newGamesWait = ({ gamesToSettle, errorsToSee }: { gamesToSettle: number; errorsToSee: number }) => gamesToSettle + errorsToSee > 0;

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
