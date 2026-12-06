import { Chess } from 'chess.js';
import type { Evaluation } from '../domain/diagnosis';
import { decisiveError, type DecisiveError, type FullGame } from '../domain/fullGame';

/** Pourquoi l'erreur décisive est arrivée, dans les mots du joueur (CONTEXT.md, Cause). */
export const CAUSES = [
  { cause: 'didnt-look', label: "Didn't look" },
  { cause: 'miscalculated', label: 'Miscalculated' },
  { cause: 'misjudged', label: 'Misjudged' },
  { cause: 'didnt-know', label: "Didn't know" },
  { cause: 'clock', label: 'Clock' },
] as const;

export type Cause = (typeof CAUSES)[number]['cause'];

export interface ErrorStep {
  key: string;
  game: FullGame;
  error: DecisiveError;
}

/**
 * Les erreurs décisives que le Check montre, la partie la plus récente d'abord : celles des nouvelles parties (`keys`,
 * dans l'ordre où elles ont été jouées) qui sont sérieuses, analysées, et dont le joueur n'a pas encore dit la cause.
 */
export function errorSteps(
  keys: readonly string[],
  games: ReadonlyMap<string, FullGame>,
  analyses: ReadonlyMap<string, readonly Evaluation[]>,
  causes: Readonly<Record<string, Cause>>,
): ErrorStep[] {
  const steps: ErrorStep[] = [];
  for (const key of [...keys].reverse()) {
    const game = games.get(key);
    const analysis = analyses.get(key);
    if (!game || !analysis || causes[key]) continue;
    const error = decisiveError(game, analysis);
    if (error) steps.push({ key, game, error });
  }
  return steps;
}

/**
 * Le Check attend avant son bilan tant qu'une nouvelle partie peut encore avoir une erreur décisive : sérieuse, pas
 * gagnée, en cours d'analyse sur cet appareil. Un appareil qui n'analyse pas ne fait pas attendre.
 */
export function stillReading(
  keys: readonly string[],
  games: ReadonlyMap<string, FullGame>,
  analyses: ReadonlyMap<string, unknown>,
  { loaded, analysing }: { loaded: boolean; analysing: boolean },
): boolean {
  if (!loaded) return true;
  return analysing && keys.some((key) => games.has(key) && games.get(key)!.score !== 1 && !analyses.has(key));
}

/** Les FEN avant et après l'erreur, pour nommer les coups du moteur. */
export function errorPositions(step: ErrorStep): { before: string; after: string } {
  const chess = new Chess();
  for (const san of step.game.moves.slice(0, step.error.ply)) chess.move(san);
  const before = chess.fen();
  chess.move(step.error.played);
  return { before, after: chess.fen() };
}

/** Le Lichess où rejouer la position contre l'ordinateur : la partie elle-même pour une partie Lichess. */
export function lichessUrl(step: ErrorStep): string {
  const colour = step.game.side === 'w' ? 'white' : 'black';
  const [source, id] = step.key.split(':');
  if (source === 'lichess') return `https://lichess.org/${id}/${colour}#${step.error.ply}`;
  return `https://lichess.org/analysis/standard/${errorPositions(step).before.replaceAll(' ', '_')}?color=${colour}`;
}
