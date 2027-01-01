import { Chess } from 'chess.js';
import type { Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import { chancesOf } from './habits';

// PROTOTYPE (route /dev/points) : où le joueur perd ses points. Règle à valider par PMG avant toute mise en ligne.

export type Phase = 'opening' | 'middlegame' | 'endgame';

export interface TurningPoint {
  /** Index du coup dans la partie, depuis 0 : la position montrée est celle d'avant. */
  ply: number;
  phase: Phase;
  before: number;
  after: number;
}

// Une partie perdue se tenait encore à 45 % ; une nulle a coûté un demi-point si le joueur était mieux, à 60 %.
const STILL_LEVEL = 0.45;
const BETTER = 0.6;
const OPENING_PLIES = 24;
// Six pièces ou moins (le seuil de Lichess, pions et rois exclus), et plus les deux dames : avec elles, c'est encore un milieu de jeu.
const ENDGAME_PIECES = 6;

function phaseAt(moves: readonly string[], ply: number): Phase {
  const chess = new Chess();
  for (const san of moves.slice(0, ply)) chess.move(san);
  const pieces = chess.board().flat().filter((piece) => piece && piece.type !== 'p' && piece.type !== 'k');
  if (pieces.length <= ENDGAME_PIECES && pieces.filter((piece) => piece?.type === 'q').length < 2) return 'endgame';
  return ply < OPENING_PLIES ? 'opening' : 'middlegame';
}

/**
 * Le coup du joueur après lequel il n'est plus jamais revenu dans la partie : le dernier joué d'une position encore
 * tenable (d'une position meilleure, pour une nulle). `null` : partie gagnée, nulle jamais meilleure, ou partie perdue
 * sans qu'un coup l'ait fait basculer (au temps, par abandon).
 */
export function turningPoint(game: FullGame, positions: readonly Evaluation[]): TurningPoint | null {
  if (game.score === 1 || positions.length !== game.moves.length + 1) return null;
  const held = game.score === 0 ? STILL_LEVEL : BETTER;
  if (chancesOf(positions[positions.length - 1], game.side) >= held) return null;
  for (let ply = game.moves.length - 1; ply >= 0; ply--) {
    if ((ply % 2 === 0) !== (game.side === 'w')) continue;
    const before = chancesOf(positions[ply], game.side);
    if (before >= held) return { ply, phase: phaseAt(game.moves, ply), before, after: chancesOf(positions[ply + 1], game.side) };
  }
  return null;
}
