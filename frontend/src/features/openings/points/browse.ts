import type { BoardArrow } from '../board/ArrowBoard';
import { uciToSan } from '../domain/diagnosis';
import type { LostGame } from '../domain/lostGames';
import { replayLine } from '../position/replay';

const engineMove = ({ game, positions }: LostGame, at: number) => uciToSan(replayLine(game.moves.slice(0, at)).fens.at(-1)!, positions[at].best);

/** Ce que le moteur jouait à la place du coup du joueur, là où la partie a basculé. */
export const betterMove = (lost: LostGame): string | null => {
  const best = engineMove(lost, lost.turn.ply);
  return best && best !== lost.game.moves[lost.turn.ply] ? best : null;
};

/** Ce que le joueur a raté : la meilleure réponse de l'adversaire à son coup. Rien quand aucun coup n'a perdu la partie. */
export const threat = (lost: LostGame): string | null => (lost.turn.stillHeld ? null : engineMove(lost, lost.turn.ply + 1));

/**
 * Les flèches de la position après `at` coups. Là où la partie a basculé, le coup joué (en rouge s'il l'a perdue) et celui du moteur ; juste après, la
 * réponse de l'adversaire ; ailleurs, la partie parle d'elle-même.
 */
export function arrowsAt(lost: LostGame, at: number): BoardArrow[] {
  const { ply } = lost.turn;
  if (at === ply) {
    const better = betterMove(lost);
    return [{ san: lost.game.moves[ply], share: 1, kind: lost.turn.stillHeld ? 'neutral' : 'costly' }, ...(better ? [{ san: better, share: 1, kind: 'engine' as const }] : [])];
  }
  const answer = at === ply + 1 ? threat(lost) : null;
  return answer ? [{ san: answer, share: 1, kind: 'engine' }] : [];
}
