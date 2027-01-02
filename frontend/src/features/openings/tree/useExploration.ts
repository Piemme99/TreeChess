import { useEffect, useMemo, useState } from 'react';
import { habitsAt, type Explored } from '../checks/useBuilder';
import { useCandidates } from '../checks/useCandidates';
import type { PlayedGame, Side } from '../domain/playedGame';
import type { Repertoire } from '../domain/repertoire';
import { replayLine } from '../position/replay';

// Les flèches du clavier traversent dix positions en une seconde : seule celle où l'on s'arrête est demandée à Lichess
// et au moteur, qui servent une position à la fois.
const SETTLE = 200;

/** Vrai une fois la position restée la même un instant. */
function useSettled(fen: string): boolean {
  const [settled, setSettled] = useState(fen);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(fen), SETTLE);
    return () => clearTimeout(timer);
  }, [fen]);
  return settled === fen;
}

/**
 * Se promener comme sur l'explorateur de Lichess : à chaque position, les coups des joueurs, ceux du joueur et le moteur,
 * sans rien construire. Éteint quand le joueur cherche son coup : tout le lui soufflerait.
 */
export function useExploration({ side, path, games, repertoire, play, enabled, avoid }: { side: Side; path: readonly string[]; games: readonly PlayedGame[]; repertoire: Repertoire; play: (san: string) => void; enabled: boolean; avoid?: readonly string[] }) {
  const fen = useMemo(() => replayLine(path).fens[path.length], [path]);
  const settled = useSettled(fen);
  const habits = useMemo(() => habitsAt(games, path), [games, path]);
  const position: Explored = { origin: { side }, start: path, path, fen, playerToMove: (fen.split(' ')[1] === 'w') === (side === 'w'), ...habits, play };
  return { position, candidates: useCandidates(position, repertoire, { enabled: enabled && settled, exploring: true, avoid }) };
}
