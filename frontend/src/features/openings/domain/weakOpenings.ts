import { buildOpeningTree, type OpeningTree } from './openingTree';
import { gamesOfLastMonths } from './period';
import type { PlayedGame, Side } from './playedGame';
import { findPriorities, type Priority } from './priorities';
import { splitWorked } from './worked';

// Au-delà de ce que la racine montre : la profondeur sert au zoom, la racine est coupée avant.
const MAX_PLIES = 24;
export const RECENT_MONTHS = 12;
const MAX_WEAK_OPENINGS = 5;

export interface OpeningTrees {
  history: Record<Side, OpeningTree>;
  recent: Record<Side, OpeningTree>;
}

const treesOf = (games: readonly PlayedGame[]): Record<Side, OpeningTree> => ({
  w: buildOpeningTree(games, 'w', MAX_PLIES),
  b: buildOpeningTree(games, 'b', MAX_PLIES),
});

/** Les arbres des parties connues au jour donné : tout l'historique, et les 12 derniers mois. */
export function openingTrees(known: readonly PlayedGame[], day: string): OpeningTrees {
  return { history: treesOf(known), recent: treesOf(gamesOfLastMonths(known, RECENT_MONTHS, new Date(day))) };
}

/**
 * Les ouvertures faibles, les mêmes rangs sur chaque écran : les cinq à faire, la pire d'abord, puis
 * les travaillées (CONTEXT.md, Worked line).
 */
export function weakOpenings(
  trees: OpeningTrees,
  worked: Parameters<typeof splitWorked>[1],
  known: readonly PlayedGame[],
): { toWork: Priority[]; treated: Priority[] } {
  return splitWorked(findPriorities(trees.history, trees.recent, Infinity), worked, known, MAX_WEAK_OPENINGS);
}
