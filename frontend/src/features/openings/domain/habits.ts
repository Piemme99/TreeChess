import { winChance, type Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import type { Side } from './playedGame';

/** Une partie sérieuse et son analyse : une position avant chaque coup plus la dernière. */
export interface AnalysedGame {
  game: FullGame;
  positions: readonly Evaluation[];
}

// Une position gagnée : 75 % de chances ou plus (environ +3) deux demi-coups de suite.
export const WON = 0.75;

/** Les chances de gain d'un camp dans une position, sur 0–1. */
export const chancesOf = (position: Evaluation, side: Side) => (side === 'w' ? winChance(position.cp) : 1 - winChance(position.cp));

/** Le camp a tenu une position gagnée deux demi-coups de suite. */
export const reachedWon = (positions: readonly Evaluation[], side: Side) =>
  positions.some((position, ply) => ply > 0 && chancesOf(positions[ply - 1], side) >= WON && chancesOf(position, side) >= WON);
