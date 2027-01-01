import { useMemo } from 'react';
import type { AnalysedGame } from '../domain/habits';
import { useGameAnalyses } from './gameAnalyses';
import { DIAGNOSED_GAMES } from './toAnalyse';

/** Les 200 dernières parties sérieuses, et celles qui ont leur analyse, de la plus ancienne à la plus récente. */
export function useAnalysedGames() {
  const { games, analyses, loaded, analysing } = useGameAnalyses();
  return useMemo(() => {
    const window = [...games.values()].slice(-DIAGNOSED_GAMES);
    const analysed = window.flatMap((game): AnalysedGame[] => {
      const positions = analyses.get(game.key);
      return positions ? [{ game, positions }] : [];
    });
    return { window, analysed, loaded, analysing };
  }, [games, analyses, loaded, analysing]);
}
