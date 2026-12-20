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

// docs/road-to-2000-pmg.md : 200 parties séparent 22 % de 12 % de positions gagnées perdues, et disent le jeu d'aujourd'hui.
export const DIAGNOSED_GAMES = 200;

/**
 * Les parties sérieuses que l'appareil lit et analyse : les 200 plus récentes, pour les points faibles, et toutes celles
 * depuis la naissance du répertoire (`birth`), que le Check peut montrer. `games` va de la plus ancienne à la plus récente.
 */
export function analysisWindow(games: readonly FullGame[], birth: string): FullGame[] {
  const serious = games.filter(isSerious);
  return serious.filter((game, index) => game.playedAt >= birth || index >= serious.length - DIAGNOSED_GAMES);
}
