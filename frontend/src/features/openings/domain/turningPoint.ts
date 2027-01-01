import type { Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import { chancesOf } from './habits';

/** Le moment où une partie a basculé (CONTEXT.md, « Turning point »). */
export interface TurningPoint {
  /** Index du coup dans la partie, depuis 0 : la position montrée est celle d'avant. */
  ply: number;
  before: number;
  after: number;
  /** La partie s'est arrêtée (temps, abandon) alors que la position du joueur tenait encore : aucun coup ne l'a perdue. */
  stillHeld: boolean;
}

// Une partie perdue se tenait encore à 45 % ; une nulle n'a coûté un demi-point que si le joueur était mieux, à 60 %.
const LEVEL = 0.45;
const BETTER = 0.6;

/**
 * Le coup du joueur après lequel il n'est plus revenu dans la partie : le dernier joué d'une position qui tenait encore
 * (d'une position meilleure, pour une nulle). `null` : rien de perdu, partie gagnée ou nulle jamais meilleure.
 * `positions` : l'analyse, une position avant chaque coup plus la dernière.
 */
export function turningPoint(game: FullGame, positions: readonly Evaluation[]): TurningPoint | null {
  if (game.score === 1 || positions.length !== game.moves.length + 1) return null;
  const held = game.score === 0 ? LEVEL : BETTER;
  const stillHeld = chancesOf(positions[positions.length - 1], game.side) >= held;
  for (let ply = game.moves.length - 1; ply >= 0; ply--) {
    if ((ply % 2 === 0) !== (game.side === 'w')) continue;
    const before = chancesOf(positions[ply], game.side);
    if (stillHeld || before >= held) return { ply, before, after: chancesOf(positions[ply + 1], game.side), stillHeld };
  }
  return null;
}
