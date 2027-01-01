import { describe, expect, it } from 'vitest';
import type { LostGame } from '../domain/lostGames';
import { mistakeHref } from './links';

const lost: LostGame = {
  game: { key: 'lichess:abc', side: 'b', moves: ['e4', 'e5', 'Nf3', 'f6', 'Nxe5'], score: 0, playedAt: '2026-12-01' },
  positions: [],
  turn: { ply: 3, before: 0.5, after: 0.2, stillHeld: false },
  reason: 'opening',
  wasWon: false,
};

describe('mistakeHref', () => {
  it('opens an opening mistake in the repertoire, on the position where it was played', () => {
    expect(mistakeHref(lost, '/v2/tree')).toBe('/v2/tree?side=b&line=e4%20e5%20Nf3&game=lichess%3Aabc');
  });
});
