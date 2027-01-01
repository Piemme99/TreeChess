import type { Evaluation } from './diagnosis';
import type { GameScore, Side } from './playedGame';
import { turningPoint } from './turningPoint';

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
  /** La partie s'est finie à la pendule. */
  onTime?: boolean;
  score: GameScore;
  playedAt: string;
}

// Dix minutes ou plus, avec ou sans incrément : 5+5 n'en est pas une, même si Lichess l'appelle rapide.
const SERIOUS_MIN_INITIAL = 600;

export const isSerious = (game: Pick<FullGame, 'initial'>) => (game.initial ?? 0) >= SERIOUS_MIN_INITIAL;

/** La cadence telle qu'on la nomme : « 10+0 », « 15+10 » ; rien si la source ne la donne pas. */
export const formatControl = ({ initial, increment }: Pick<FullGame, 'initial' | 'increment'>) => (initial ? `${initial / 60}+${increment ?? 0}` : null);

// CONTEXT.md : une gaffe perd 15 points de chances.
export const BLUNDER = 0.15;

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
 * Le coup qui a coûté la partie, dans une partie que le joueur n'a pas gagnée : celui où elle a basculé (`turningPoint`),
 * le même que sur Home (« Where you lose points »). Rien s'il coûte moins qu'une gaffe, même si une gaffe suit dans une position déjà compromise,
 * ou si la position tenait encore à la fin.
 */
export function decisiveError(game: FullGame, positions: readonly Evaluation[]): DecisiveError | null {
  const turn = turningPoint(game, positions);
  if (!turn || turn.stillHeld || turn.before - turn.after < BLUNDER) return null;
  const { ply, before, after } = turn;
  return { ply, played: game.moves[ply], best: positions[ply].best, threat: positions[ply + 1].best, before, after, ...clockOf(game, ply) };
}

function clockOf(game: FullGame, ply: number): Pick<DecisiveError, 'clockBefore' | 'timeTaken'> {
  const clocks = game.clocks;
  if (!clocks || clocks.length !== game.moves.length || game.initial === undefined) return {};
  // La pendule d'un joueur avant son coup est celle d'après son coup précédent ; l'incrément s'ajoute après chaque coup.
  const clockBefore = ply >= 2 ? clocks[ply - 2] : game.initial * 100;
  return { clockBefore, timeTaken: Math.max(0, clockBefore + (game.increment ?? 0) * 100 - clocks[ply]) };
}
