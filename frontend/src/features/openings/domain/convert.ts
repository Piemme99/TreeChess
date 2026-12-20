import { chancesOf, MIN_REACHED, WON, wonPositions, type AnalysedGame } from './habits';
import { slipPly, type FullGame } from './fullGame';
import { addDays, answered, isDue, type ReviewState } from './review';

/** Les positions à convertir d'une journée : peu, pour revenir chaque jour. */
export const PER_DAY = 3;
// La tendance se lit sur les dernières parties sérieuses analysées, face aux 200.
export const TREND_GAMES = 50;

/** Le coup qui a laissé filer une position gagnée, dans une partie perdue : la position à reconvertir. */
export interface Slip {
  game: FullGame;
  /** Index du coup dans la partie, depuis 0 : la position à rejouer est celle d'avant. */
  ply: number;
  played: string;
  /** Le coup du moteur, en UCI. */
  best?: string;
  /** Chances de gain du joueur avant et après son coup, sur 0–1. */
  before: number;
  after: number;
}

/** Dans une partie perdue, le coup qui a lâché la position gagnée (`slipPly`) : la position à reconvertir. */
export function slipOf({ game, positions }: AnalysedGame): Slip | null {
  if (game.score !== 0 || positions.length !== game.moves.length + 1) return null;
  const slip = slipPly(game, positions);
  if (!slip) return null;
  const { ply, lost } = slip;
  const before = chancesOf(positions[ply], game.side);
  return { game, ply, played: game.moves[ply], best: positions[ply].best, before, after: before - lost };
}

/** Les positions à reconvertir, la partie la plus récente d'abord. `games` va de la plus ancienne à la plus récente. */
export const slipsOf = (games: readonly AnalysedGame[]): Slip[] => games.flatMap((game) => slipOf(game) ?? []).reverse();

/**
 * La séance du jour : les positions dues (jamais vues, ou revenues), la plus récente d'abord, jusqu'à 3 par jour en
 * comptant celles déjà faites aujourd'hui. `done` : celles répondues aujourd'hui.
 */
export function convertToday(slips: readonly Slip[], state: ReviewState, today: string): { positions: Slip[]; done: number } {
  const done = slips.filter(({ game }) => state.get(game.key)?.reviewedAt === today).length;
  const due = slips.filter(({ game }) => isDue(state, game.key, today));
  return { positions: due.slice(0, Math.max(0, PER_DAY - done)), done };
}

// Gardée du premier coup, une position revient dans une semaine : demain, elle prendrait la place des nouvelles.
const FIRST_KEPT = 7;

/** Une réponse : lâchée, la position revient demain ; gardée, plus loin à chaque fois, une semaine la première. */
export function convertAnswered(state: ReviewState, key: string, kept: boolean, today: string): ReviewState {
  if (!kept || state.has(key)) return answered(state, key, kept, today);
  return new Map(state).set(key, { box: 2, due: addDays(today, FIRST_KEPT), reviewedAt: today });
}

/** Les positions dont la dernière réponse a gardé le gain. */
export const convertedCount = (slips: readonly Slip[], state: ReviewState) =>
  slips.filter(({ game }) => {
    const card = state.get(game.key);
    return card !== undefined && !card.missed;
  }).length;

/** Le coup essayé garde le gain : c'est celui du moteur, ou la position reste gagnée après lui. */
export const keepsWin = (tried: string, bestSan: string | undefined, chancesAfter: number) => tried === bestSan || chancesAfter >= WON;

/**
 * La part des positions gagnées perdues sur les 50 dernières parties sérieuses analysées : ce qui dit si le travail
 * paie dans les parties. Rien sous 10 positions gagnées, comme pour l'habitude.
 */
export function recentWonLost(games: readonly AnalysedGame[]): number | null {
  const { player } = wonPositions(games.slice(-TREND_GAMES));
  return player.reached >= MIN_REACHED ? player.lost / player.reached : null;
}
