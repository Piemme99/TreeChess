import { reachedWon, type AnalysedGame } from './habits';
import { lossReason, type Reason } from './lossReason';
import { turningPoint, type TurningPoint } from './turningPoint';

export interface LostGame extends AnalysedGame {
  turn: TurningPoint;
  reason: Reason;
  /** Le joueur a tenu une position gagnée dans cette partie. */
  wasWon: boolean;
}

/** Les parties qui ont coûté des points, avec leur raison ; `games` et la réponse vont de la plus ancienne à la plus récente. */
export const lostGames = (games: readonly AnalysedGame[]): LostGame[] =>
  games.flatMap(({ game, positions }) => {
    const turn = turningPoint(game, positions);
    return turn ? [{ game, positions, turn, reason: lossReason(game, positions, turn), wasWon: reachedWon(positions, game.side) }] : [];
  });

const REASONS: readonly Reason[] = ['opening', 'hanging', 'tactic', 'mate', 'clock', 'other'];

/** Les cases de la varicelle : la plus pleine d'abord ; celle sans raison nette en dernier, elle ne dit pas quoi travailler. */
export const reasonBoxes = (lost: readonly LostGame[]) =>
  REASONS.map((reason) => ({ reason, games: lost.filter((one) => one.reason === reason) })).sort(
    (a, b) => Number(a.reason === 'other') - Number(b.reason === 'other') || b.games.length - a.games.length,
  );
