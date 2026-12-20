import type { PlayedGame } from './playedGame';

export function gamesOfLastMonths(games: readonly PlayedGame[], months: number, today: Date): PlayedGame[] {
  const since = new Date(today);
  since.setUTCMonth(since.getUTCMonth() - months);
  const sinceIso = since.toISOString().slice(0, 10);
  return games.filter((game) => game.playedAt >= sinceIso);
}

/** La fenêtre des habitudes et des ouvertures faibles (CONTEXT.md : « the last 12 months »). */
export const RECENT_MONTHS = 12;

/** Les parties des 12 derniers mois au jour donné. */
export const recentGames = (games: readonly PlayedGame[], day: string): PlayedGame[] => gamesOfLastMonths(games, RECENT_MONTHS, new Date(day));
