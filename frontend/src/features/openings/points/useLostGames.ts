import { useMemo } from 'react';
import { useAnalysedGames } from '../analysis/useAnalysedGames';
import { lostGames } from '../domain/lostGames';

/** Les parties sérieuses non gagnées du joueur, chacune avec le moment où elle a basculé et sa raison. */
export function useLostGames() {
  const { window, analysed, loaded, failed } = useAnalysedGames();
  return useMemo(() => {
    const lost = lostGames(analysed);
    return { loaded, failed, serious: window.length, analysed: analysed.length, notWon: analysed.filter(({ game }) => game.score !== 1).length, lost };
  }, [window, analysed, loaded, failed]);
}
