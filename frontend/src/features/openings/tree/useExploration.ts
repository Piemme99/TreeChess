import { useMemo } from 'react';
import { habitsAt, type Explored } from '../checks/useBuilder';
import { useCandidates } from '../checks/useCandidates';
import type { PlayedGame, Side } from '../domain/playedGame';
import { replayLine } from '../position/replay';

/**
 * Se promener comme sur l'explorateur de Lichess : à chaque position, les coups des joueurs, ceux du joueur et le moteur,
 * sans rien construire. Éteint quand le joueur cherche son coup : tout le lui soufflerait.
 */
export function useExploration({ side, path, games, play, enabled }: { side: Side; path: readonly string[]; games: readonly PlayedGame[]; play: (san: string) => void; enabled: boolean }) {
  const fen = useMemo(() => replayLine(path).fens[path.length], [path]);
  const habits = useMemo(() => habitsAt(games, path), [games, path]);
  const position: Explored = { origin: { side }, start: path, path, fen, playerToMove: (fen.split(' ')[1] === 'w') === (side === 'w'), ...habits, play };
  return { position, candidates: useCandidates(position, { enabled, exploring: true }) };
}
