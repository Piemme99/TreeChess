import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { Evaluation } from './diagnosis';
import { BLUNDER, type FullGame } from './fullGame';
import type { TurningPoint } from './turningPoint';

/** Pourquoi une partie non gagnée a basculé, une seule raison par partie (CONTEXT.md, « Loss reason »). */
export type Reason = 'opening' | 'clock' | 'mate' | 'hanging' | 'tactic' | 'other';

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
// Les 12 premiers coups, comme dans docs/road-to-2000-pmg.md.
const OPENING_PLIES = 24;
// Moins d'un dixième de la pendule : une minute en 10+0.
const SHORT_CLOCK = 0.1;
// Trois coups adverses : au-delà, la perte ne vient plus du coup.
const TACTIC_PLIES = 6;
const PIECE = 2;

const balance = (chess: Chess, side: 'w' | 'b') =>
  chess.board().flat().reduce((sum, piece) => sum + (piece ? (piece.color === side ? 1 : -1) * VALUE[piece.type] : 0), 0);

/** Une pièce que l'adversaire vient de prendre et que le moteur reprend : ne pas la reprendre, c'est la perdre. */
function recapture(chess: Chess, before: Move | undefined, best: string | undefined): number {
  return before?.captured && best?.slice(2, 4) === before.to && chess.get(before.to) ? VALUE[before.promotion ?? before.piece] : 0;
}

/**
 * Dans l'ordre : pendule presque vide, mat laissé, pièce prise au coup suivant, matériel perdu en quelques coups, ouverture, le
 * reste. Une gaffe reste une gaffe au 11e coup : l'ouverture ne prend que ce
 * qui bascule tôt sur un coup imprécis, moins de 15 points.
 */
export function lossReason(game: FullGame, positions: readonly Evaluation[], { ply, stillHeld, before, after: left }: TurningPoint): Reason {
  // La position tenait encore : c'est la fin de partie qui compte, pas le coup.
  if (stillHeld && game.onTime) return 'clock';
  const clock = stillHeld ? game.clocks?.[ply] : ply >= 2 ? game.clocks?.[ply - 2] : undefined;
  if (clock !== undefined && game.initial && clock < game.initial * 100 * SHORT_CLOCK) return 'clock';
  // Aucun coup n'a perdu la partie : rien d'autre à y lire.
  if (stillHeld) return 'other';
  const after = positions[ply + 1];
  const sign = game.side === 'w' ? -1 : 1;
  if (after.mate !== undefined && after.mate * sign >= 0) return 'mate';

  const chess = new Chess();
  let last: Move | undefined;
  for (const san of game.moves.slice(0, ply)) last = chess.move(san);
  const start = balance(chess, game.side) + recapture(chess, last, positions[ply].best);
  chess.move(game.moves[ply]);
  if (after.best) {
    const reply = new Chess(chess.fen());
    const taken = reply.move({ from: after.best.slice(0, 2), to: after.best.slice(2, 4), promotion: after.best[4] });
    if (taken.captured) {
      // Reprise possible : la prise ne coûte que la différence.
      const back = reply.moves({ verbose: true }).some((move) => move.to === taken.to);
      const net = start - balance(reply, game.side) - (back ? VALUE[taken.promotion ?? taken.piece] : 0);
      if (net >= PIECE) return 'hanging';
    }
  }
  // Un échange en cours fausserait le compte : on lit deux positions de suite, après un coup de chaque camp.
  // Une partie abandonnée sur la perte n'a pas de second coup : elle compte.
  let previous = false;
  for (const [index, san] of game.moves.slice(ply + 1, ply + 1 + TACTIC_PLIES).entries()) {
    chess.move(san);
    const down = start - balance(chess, game.side) >= PIECE;
    if (down && (previous || ply + 2 + index === game.moves.length)) return 'tactic';
    previous = down;
  }
  const blunder = before - left >= BLUNDER;
  // Parti ou maté dans les trois coups d'une gaffe : la perte était là, même si la partie s'arrête avant qu'on la voie.
  if (blunder && game.score === 0 && game.moves.length <= ply + 1 + TACTIC_PLIES) return 'tactic';
  return ply < OPENING_PLIES && !blunder ? 'opening' : 'other';
}
