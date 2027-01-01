import { useMemo } from 'react';
import type { PlayedGame, Side } from '../domain/playedGame';
import { recentGames } from '../domain/period';
import { openingTrees, weakOpenings } from '../domain/weakOpenings';
import type { WorkedLine } from '../replay/useWorkedLines';
import type { SessionStep } from '../session/steps';
import type { useReplayedSession } from '../session/useReplayedSession';
import { buildRepertoireMap, type MapNode } from './repertoireMap';

// Un ajout reste déplié sur la carte pendant deux semaines de jeu.
const FRESH_DAYS = 14;
const daysBefore = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** Les deux cartes du répertoire, les arbres récents qu'elles dessinent, et les ouvertures faibles dans l'ordre de Home. */
export function useRepertoireMaps(
  known: readonly PlayedGame[],
  day: string,
  repertoires: ReturnType<typeof useReplayedSession>['repertoires'],
  steps: readonly SessionStep[],
  createdAt: string,
  worked: readonly WorkedLine[],
) {
  return useMemo(() => {
    const trees = openingTrees(known, recentGames(known, day));
    const { recent } = trees;
    // Les travaillées restent sur la carte après les cinq à faire : « Open » y amène encore.
    const { toWork, treated } = weakOpenings(trees, worked, known);
    const priorities = [...toWork, ...treated];
    const toSettle: Record<Side, Map<string, number>> = { w: new Map(), b: new Map() };
    for (const step of steps) {
      const position = step.games[0].check.position;
      // Des décisions, pas des parties : la même unité que « N to settle ».
      toSettle[step.side].set(position, (toSettle[step.side].get(position) ?? 0) + 1);
    }
    const maps: Record<Side, MapNode> = {
      w: buildRepertoireMap(repertoires.w, recent.w, { toSettle: toSettle.w, priorities, createdAt, freshSince: daysBefore(day, FRESH_DAYS) }),
      b: buildRepertoireMap(repertoires.b, recent.b, { toSettle: toSettle.b, priorities, createdAt, freshSince: daysBefore(day, FRESH_DAYS) }),
    };
    return { maps, recent, priorities, toDo: toWork.length };
  }, [known, day, repertoires, steps, createdAt, worked]);
}
