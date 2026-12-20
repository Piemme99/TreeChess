import { useMemo } from 'react';
import { useGameAnalyses } from '../analysis/gameAnalyses';
import { DIAGNOSED_GAMES } from '../analysis/toAnalyse';
import { recentWonLost, slipsOf } from '../domain/convert';
import { clockAtMove30, lastWonLost, MIN_ANALYSED, rankWeakPoints, wonLostWeakPoint, wonPositions, type AnalysedGame } from '../domain/habits';
import type { Priority } from '../domain/priorities';

/** Les 200 dernières parties sérieuses, et celles qui ont leur analyse, de la plus ancienne à la plus récente. */
export function useAnalysedGames() {
  const { games, seriousYear, analyses, loaded, analysing } = useGameAnalyses();
  return useMemo(() => {
    const window = [...games.values()].slice(-DIAGNOSED_GAMES);
    const analysed = window.flatMap((game): AnalysedGame[] => {
      const positions = analyses.get(game.key);
      return positions ? [{ game, positions }] : [];
    });
    return { window, analysed, seriousYear, loaded, analysing };
  }, [games, seriousYear, analyses, loaded, analysing]);
}

/**
 * Les points faibles du joueur, une seule liste (DECISIONS.md, « Beyond the opening ») : ses habitudes, lues sur ses 200
 * dernières parties sérieuses analysées, et ses ouvertures faibles à travailler (`openings`), pesées sur les parties
 * des 12 derniers mois (`recentGames`). Avec ses chiffres face à ses adversaires dans les mêmes parties.
 */
export function useDiagnosis(openings: readonly Priority[], recentGames: number) {
  const { window, analysed, seriousYear, loaded, analysing } = useAnalysedGames();
  return useMemo(() => {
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
      /** Les positions gagnées lâchées, à reconvertir, et la part perdue sur les 50 dernières parties. */
      slips: enough ? slipsOf(analysed) : [],
      recent: enough ? recentWonLost(analysed) : null,
      weakPoints: rankWeakPoints(habit ? [habit] : [], openings, recentGames, seriousYear),
    };
  }, [window, analysed, seriousYear, loaded, analysing, openings, recentGames]);
}

export type Diagnosis = ReturnType<typeof useDiagnosis>;
