import { useMemo } from 'react';
import { liveGames } from '../checks/decisions';
import { recentGames } from '../domain/period';
import { gamesUntil } from '../domain/replay';
import { useSource } from '../source/useSource';
import { useRepertoires } from './useRepertoires';
import { useReplayDay } from './useReplayDay';
import { useStoppedMoves } from './useStoppedMoves';

/**
 * Les parties et le répertoire au jour rejoué, ce que chaque écran lit : les parties connues ce jour-là, celles des
 * 12 derniers mois, celles contrôlées contre le répertoire du jour, et les coups que le joueur ne joue plus.
 */
export function useReplayedGames() {
  const source = useSource();
  const replay = useReplayDay(source.games, source.firstDay, source.replay);
  const { clear: forgetRepertoire, ...repertoire } = useRepertoires(source.games, source.start);
  const known = useMemo(() => gamesUntil(source.games, replay.day), [source.games, replay.day]);
  const recent = useMemo(() => recentGames(known, replay.day), [known, replay.day]);
  const { clear: forgetKept, ...stoppedMoves } = useStoppedMoves(repertoire.repertoires, known, source.start);
  const { repertoireOn } = repertoire;
  const lived = useMemo(() => liveGames(source.games, repertoireOn, source.firstDay, replay.day), [source, repertoireOn, replay.day]);

  return {
    source,
    replay,
    known,
    /** Les parties connues des 12 derniers mois. */
    recent,
    lived,
    ...repertoire,
    ...stoppedMoves,
    forgetAdditions: () => {
      forgetRepertoire();
      forgetKept();
    },
  };
}
