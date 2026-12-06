import type { Evaluation } from '../domain/diagnosis';
import { isSerious, type FullGame } from '../domain/fullGame';

/** Une analyse telle que l'envoie GET /api/v2/analyses. */
export interface StoredAnalysis {
  source: string;
  id: string;
  engine: string;
  positions: Evaluation[];
}

/** Les analyses gardées qui valent pour ces parties : faites avec ce réglage, une position par coup plus la dernière. */
export function usableAnalyses(games: readonly FullGame[], stored: readonly StoredAnalysis[], engine: string): Map<string, Evaluation[]> {
  const plies = new Map(games.map((game) => [game.key, game.moves.length]));
  const usable = new Map<string, Evaluation[]>();
  for (const analysis of stored) {
    const key = `${analysis.source}:${analysis.id}`;
    if (analysis.engine === engine && plies.get(key) === analysis.positions.length - 1) usable.set(key, analysis.positions);
  }
  return usable;
}

/** Les parties sérieuses qui attendent leur analyse, la plus récente d'abord : c'est elle que le Check montrera. */
export function toAnalyse(games: readonly FullGame[], analysed: ReadonlyMap<string, unknown>): FullGame[] {
  return games.filter((game) => isSerious(game) && game.moves.length > 0 && !analysed.has(game.key)).reverse();
}
