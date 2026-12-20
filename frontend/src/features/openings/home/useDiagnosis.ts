import { useMemo } from 'react';
import { useGameAnalyses } from '../analysis/gameAnalyses';
import { DIAGNOSED_GAMES } from '../analysis/toAnalyse';
import { clockAtMove30, lastWonLost, MIN_ANALYSED, rankWeakPoints, wonLostWeakPoint, wonPositions, type AnalysedGame } from '../domain/habits';
import type { Priority } from '../domain/priorities';

/**
 * Les points faibles du joueur, une seule liste (README « Beyond the opening ») : ses habitudes, lues sur ses 200
 * dernières parties sérieuses analysées, et ses ouvertures faibles à travailler (`openings`), pesées sur les parties
 * des 12 derniers mois (`recentGames`). Avec ses chiffres face à ses adversaires dans les mêmes parties.
 */
export function useDiagnosis(openings: readonly Priority[], recentGames: number) {
  const { games, seriousYear, analyses, loaded, analysing } = useGameAnalyses();
  return useMemo(() => {
    const window = [...games.values()].slice(-DIAGNOSED_GAMES);
    const analysed = window.flatMap((game): AnalysedGame[] => {
      const positions = analyses.get(game.key);
      return positions ? [{ game, positions }] : [];
    });
    const enough = analysed.length >= MIN_ANALYSED;
    const won = wonPositions(analysed);
    const habit = enough ? wonLostWeakPoint(won, analysed.length) : null;
    return {
      loaded,
      analysing,
      serious: window.length,
      analysed: analysed.length,
      won: enough ? won : null,
      clock: window.length >= MIN_ANALYSED ? clockAtMove30(window) : null,
      wonLost: habit ? lastWonLost(analysed) : null,
      weakPoints: rankWeakPoints(habit ? [habit] : [], openings, recentGames, seriousYear),
    };
  }, [games, seriousYear, analyses, loaded, analysing, openings, recentGames]);
}

export type Diagnosis = ReturnType<typeof useDiagnosis>;
