import type { Evaluation } from './diagnosis';
import { winChance } from './diagnosis';
import { lostChances } from './judgement';
import type { GameScore, Side } from './playedGame';

/** Une partie entière, telle que l'envoie GET /api/v2/games/full, lue pour le diagnostic. */
export interface FullGame {
  key: string;
  side: Side;
  moves: string[];
  /** Centisecondes restant à celui qui vient de jouer, après chaque demi-coup ; absentes si la source n'en donne pas. */
  clocks?: number[];
  /** Secondes. */
  initial?: number;
  increment?: number;
  score: GameScore;
  playedAt: string;
}

// Dix minutes ou plus, avec ou sans incrément : 5+5 n'en est pas une, même si Lichess l'appelle rapide.
const SERIOUS_MIN_INITIAL = 600;

export const isSerious = (game: Pick<FullGame, 'initial'>) => (game.initial ?? 0) >= SERIOUS_MIN_INITIAL;

// Seuils de CONTEXT.md : une gaffe perd 15 points de chances ; jouée sous 30 %, la partie était déjà perdue.
const BLUNDER = 0.15;
const STILL_IN_GAME = 0.3;

export interface DecisiveError {
  /** Index du coup dans la partie, depuis 0. */
  ply: number;
  played: string;
  /** Le coup du moteur, en UCI. */
  best?: string;
  /** Ce que l'adversaire pouvait jouer après l'erreur, selon le moteur, en UCI. */
  threat?: string;
  /** Chances de gain du joueur, sur 0–1, avant et après son coup. */
  before: number;
  after: number;
  /** Centisecondes à la pendule du joueur avant le coup, et le temps qu'il y a passé ; absents sans pendules. */
  clockBefore?: number;
  timeTaken?: number;
}

/**
 * Le coup qui a coûté la partie : la plus grosse gaffe du joueur jouée quand il avait encore 30 %, dans une partie qu'il
 * n'a pas gagnée. `positions` : l'analyse, une position avant chaque coup plus la dernière.
 */
export function decisiveError(game: FullGame, positions: readonly Evaluation[]): DecisiveError | null {
  if (game.score === 1 || positions.length !== game.moves.length + 1) return null;
  let worst: { ply: number; lost: number } | null = null;
  for (let ply = game.side === 'w' ? 0 : 1; ply < game.moves.length; ply += 2) {
    const before = positions[ply];
    const after = positions[ply + 1];
    const chances = game.side === 'w' ? winChance(before.cp) : 1 - winChance(before.cp);
    if (chances < STILL_IN_GAME) continue;
    const lost = lostChances(before.cp, after.cp, game.side);
    if (lost >= BLUNDER && (!worst || lost > worst.lost)) worst = { ply, lost };
  }
  if (!worst) return null;
  const { ply, lost } = worst;
  const before = game.side === 'w' ? winChance(positions[ply].cp) : 1 - winChance(positions[ply].cp);
  return { ply, played: game.moves[ply], best: positions[ply].best, threat: positions[ply + 1].best, before, after: before - lost, ...clockOf(game, ply) };
}

function clockOf(game: FullGame, ply: number): Pick<DecisiveError, 'clockBefore' | 'timeTaken'> {
  const clocks = game.clocks;
  if (!clocks || clocks.length !== game.moves.length || game.initial === undefined) return {};
  // La pendule d'un joueur avant son coup est celle d'après son coup précédent ; l'incrément s'ajoute après chaque coup.
  const clockBefore = ply >= 2 ? clocks[ply - 2] : game.initial * 100;
  return { clockBefore, timeTaken: Math.max(0, clockBefore + (game.increment ?? 0) * 100 - clocks[ply]) };
}
