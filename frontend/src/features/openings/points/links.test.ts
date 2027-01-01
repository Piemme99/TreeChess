import { describe, expect, it } from 'vitest';
import type { LostGame } from '../domain/lostGames';
import type { Reason } from '../domain/lossReason';
import { lostGameHref } from './links';

const lost = (reason: Reason): LostGame => ({
  game: { key: 'lichess:abc', side: 'b', moves: ['e4', 'e5', 'Nf3', 'f6', 'Nxe5'], score: 0, playedAt: '2026-12-01' },
  positions: [],
  turn: { ply: 3, before: 0.5, after: 0.2, stillHeld: false },
  reason,
  wasWon: false,
});
const pages = { tree: '/v2/tree', game: '/v2/points' };

describe('lostGameHref', () => {
  it('opens an opening mistake in the repertoire, on the position where it was played', () => {
    expect(lostGameHref(lost('opening'), pages)).toBe('/v2/tree?side=b&line=e4%20e5%20Nf3&game=lichess%3Aabc');
  });

  it('opens the game itself when no tool works on its reason yet', () => {
    expect(lostGameHref(lost('tactic'), pages)).toBe('/v2/points?game=lichess%3Aabc');
  });
});
