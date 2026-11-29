import type { GameCheck } from '../domain/gameCheck';
import type { PlayedGame } from '../domain/playedGame';

export type OpeningOutcome = 'followed' | 'opponent-left' | 'player-left' | 'no-prep';

/**
 * Qui est sorti du répertoire le premier : l'ouverture est réussie tant que ce n'est pas le joueur. Un premier coup
 * adverse hors répertoire, avec les Noirs, ne laisse aucun coup de prépa joué : il n'y avait pas de prépa.
 */
export function openingOutcome(check: GameCheck): OpeningOutcome {
  if (check.kind === 'left') return 'player-left';
  if (check.kind === 'uncovered') return check.ply ? 'opponent-left' : 'no-prep';
  return check.plies ? 'followed' : 'no-prep';
}

export interface DayTally {
  won: number;
  drawn: number;
  lost: number;
  prepFollowed: number;
}

export function dayTally(games: readonly { game: PlayedGame; check: GameCheck }[]): DayTally {
  const tally: DayTally = { won: 0, drawn: 0, lost: 0, prepFollowed: 0 };
  for (const { game, check } of games) {
    if (game.score === 1) tally.won++;
    else if (game.score === 0) tally.lost++;
    else tally.drawn++;
    const outcome = openingOutcome(check);
    if (outcome === 'followed' || outcome === 'opponent-left') tally.prepFollowed++;
  }
  return tally;
}
