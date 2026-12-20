import { winChance, type Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import type { Side } from './playedGame';
import type { Priority } from './priorities';

/** Une partie sérieuse et son analyse : une position avant chaque coup plus la dernière. */
export interface AnalysedGame {
  game: FullGame;
  positions: readonly Evaluation[];
}

// CONTEXT.md, « Weak point » : en dessous, les chiffres d'un joueur ne disent rien.
export const MIN_ANALYSED = 30;
// Une habitude se compare sur au moins 10 parties de chaque côté, comme une ouverture faible.
export const MIN_REACHED = 10;
// Une position gagnée : 75 % de chances ou plus (environ +3) deux demi-coups de suite.
export const WON = 0.75;
/**
 * Les joueurs de 2000–2300 en 10+0 sur Lichess (1 314 camps, méthode dans docs/road-to-2000-pmg.md) : la part de leurs
 * positions gagnées perdues. La pendule n'y est pas : elle ne se compare qu'à la même cadence.
 */
export const LEVEL_2000 = { wonLost: 0.135 };

// Le coup 30 d'un joueur, le repère de la pendule dans docs/road-to-2000-pmg.md.
const CLOCK_MOVE = 30;

/** Les chances de gain d'un camp dans une position, sur 0–1. */
export const chancesOf = (position: Evaluation, side: Side) => (side === 'w' ? winChance(position.cp) : 1 - winChance(position.cp));
const other = (side: Side): Side => (side === 'w' ? 'b' : 'w');

/** Le premier demi-coup après lequel le camp a tenu une position gagnée deux demi-coups de suite ; -1 s'il n'y en a pas. */
const wonAt = (positions: readonly Evaluation[], side: Side) =>
  positions.findIndex((position, ply) => ply > 0 && chancesOf(positions[ply - 1], side) >= WON && chancesOf(position, side) >= WON);

/** Le camp a tenu une position gagnée deux demi-coups de suite. */
export const reachedWon = (positions: readonly Evaluation[], side: Side) => wonAt(positions, side) >= 0;

/**
 * La position gagnée à rejouer : dans la dernière partie que le joueur a perdue après en avoir tenu une, les coups
 * jusqu'au moment où il la tenait. `games` va de la plus ancienne à la plus récente.
 */
export function lastWonLost(games: readonly AnalysedGame[]): { game: FullGame; path: string[] } | null {
  for (const { game, positions } of [...games].reverse()) {
    const ply = game.score === 0 ? wonAt(positions, game.side) : -1;
    if (ply >= 0) return { game, path: game.moves.slice(0, ply) };
  }
  return null;
}

/** Ce qu'un camp a fait de ses positions gagnées : combien de parties en ont eu une, et les points marqués dans celles-ci. */
export interface FromWon {
  reached: number;
  lost: number;
  /** Les points de chaque partie atteinte, 1, ½ ou 0. */
  scores: number[];
}

/** Le joueur et ses adversaires dans les mêmes parties : ses pairs, au même niveau, à la même cadence. */
export interface Peers<T> {
  player: T;
  opponents: T;
}

export function wonPositions(games: readonly AnalysedGame[]): Peers<FromWon> {
  const tally = (): FromWon => ({ reached: 0, lost: 0, scores: [] });
  const result = { player: tally(), opponents: tally() };
  for (const { game, positions } of games) {
    for (const [who, side, score] of [['player', game.side, game.score], ['opponents', other(game.side), 1 - game.score]] as const) {
      if (!reachedWon(positions, side)) continue;
      result[who].reached++;
      if (score === 0) result[who].lost++;
      result[who].scores.push(score);
    }
  }
  return result;
}

/** La part de pendule qui reste à un camp après son 30e coup, en moyenne sur les parties qui y arrivent. */
export interface ClockAt {
  games: number;
  share: number;
}

export function clockAtMove30(games: readonly FullGame[]): Peers<ClockAt> {
  const sums = { player: { games: 0, total: 0 }, opponents: { games: 0, total: 0 } };
  for (const game of games) {
    if (!game.clocks || game.clocks.length !== game.moves.length || !game.initial) continue;
    for (const [who, side] of [['player', game.side], ['opponents', other(game.side)]] as const) {
      const ply = (CLOCK_MOVE - 1) * 2 + (side === 'w' ? 0 : 1);
      if (ply >= game.clocks.length) continue;
      sums[who].games++;
      sums[who].total += Math.min(1, game.clocks[ply] / (game.initial * 100));
    }
  }
  const average = ({ games, total }: { games: number; total: number }): ClockAt => ({ games, share: games ? total / games : 0 });
  return { player: average(sums.player), opponents: average(sums.opponents) };
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const variance = (values: readonly number[]) => {
  const m = mean(values);
  return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length - 1);
};

/** Une habitude où le joueur fait moins bien que ses pairs au-delà du bruit. */
export interface HabitWeakPoint {
  kind: 'won-lost';
  /** Part des positions gagnées perdues, chez le joueur et chez ses adversaires. */
  player: number;
  opponents: number;
  reached: number;
  /** Points de partie à gagner pour 100 parties sérieuses. */
  per100: number;
}

/**
 * Les positions gagnées perdues sont un point faible quand le joueur y marque moins que ses adversaires dans les mêmes
 * parties, d'au moins une erreur type. Ce qu'il y gagnerait : ses parties gagnées jouées comme eux, pour 100 parties.
 */
export function wonLostWeakPoint(won: Peers<FromWon>, games: number): HabitWeakPoint | null {
  const { player, opponents } = won;
  if (player.reached < MIN_REACHED || opponents.reached < MIN_REACHED || !games) return null;
  const gap = mean(opponents.scores) - mean(player.scores);
  const noise = Math.sqrt(variance(player.scores) / player.reached + variance(opponents.scores) / opponents.reached);
  if (gap <= noise) return null;
  return {
    kind: 'won-lost',
    player: player.lost / player.reached,
    opponents: opponents.lost / opponents.reached,
    reached: player.reached,
    per100: (player.reached / games) * gap * 100,
  };
}

export type WeakPoint = { kind: 'habit'; habit: HabitWeakPoint; per100: number } | { kind: 'opening'; priority: Priority; per100: number };

/**
 * Une seule liste, une habitude à côté des ouvertures faibles, rangée par points à gagner pour 100 parties de toute
 * cadence sur les 12 derniers mois (`recentGames`) : une ouverture pèse les points qu'elle y a coûtés ; une habitude,
 * mesurée sur les parties sérieuses, pèse au prorata de celles-ci (`seriousGames`) : un joueur qui joue surtout du
 * blitz y perd moins de points.
 */
export function rankWeakPoints(habits: readonly HabitWeakPoint[], openings: readonly Priority[], recentGames: number, seriousGames: number): WeakPoint[] {
  const seriousShare = recentGames ? Math.min(1, seriousGames / recentGames) : 1;
  return [
    ...habits.map((habit): WeakPoint => ({ kind: 'habit', habit, per100: habit.per100 * seriousShare })),
    ...(recentGames ? openings.map((priority): WeakPoint => ({ kind: 'opening', priority, per100: (priority.pointsToGain / recentGames) * 100 })) : []),
  ].sort((a, b) => b.per100 - a.per100);
}
