import { describe, expect, it } from 'vitest';
import type { GameCheck } from '../domain/gameCheck';
import type { PlayedGame } from '../domain/playedGame';
import { dayTally } from './dayGames';

const game = (score: PlayedGame['score'], check: GameCheck) => ({ game: { side: 'w' as const, moves: ['e4', 'e5'], score, playedAt: '2026-11-29' }, check });
const off = (kind: 'left' | 'uncovered', ply = 2): GameCheck => ({ kind, ply, played: 'Bc4', planned: ['Nf3'], position: 'x' });

describe('dayTally', () => {
  it('counts the prep as followed when the opponent left the repertoire first, not when the player did', () => {
    const tally = dayTally([game(1, { kind: 'followed', plies: 6 }), game(0, off('uncovered')), game(1, off('left'))]);
    expect(tally.prepFollowed).toBe(2);
  });

  it('does not count as prep followed a game the repertoire had nothing for', () => {
    expect(dayTally([game(0.5, { kind: 'followed', plies: 0 })]).prepFollowed).toBe(0);
  });

  it("does not count as prep followed a game whose opponent's first move is off the repertoire", () => {
    expect(dayTally([game(1, off('uncovered', 0))]).prepFollowed).toBe(0);
  });
});
