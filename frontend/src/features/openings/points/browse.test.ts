import { describe, expect, it } from 'vitest';
import type { LostGame } from '../domain/lostGames';
import { arrowsAt } from './browse';

/** 2…f6 au lieu de 2…Nc6 ; les Blancs répondent 3.Nxe5. */
const lost = (stillHeld = false): LostGame => ({
  game: { key: 'g', side: 'b', moves: ['e4', 'e5', 'Nf3', 'f6', 'Bc4', 'd6'], score: 0, playedAt: '2026-12-01' },
  positions: [{}, {}, {}, { best: 'b8c6' }, { best: 'f3e5' }, { best: 'g8e7' }, {}].map((position) => ({ cp: 0, ...position })),
  turn: { ply: 3, before: 0.5, after: 0.2, stillHeld },
  reason: 'tactic',
  wasWon: false,
});
const shown = (game: LostGame, at: number) => arrowsAt(game, at).map((arrow) => [arrow.san, 'kind' in arrow && arrow.kind]);

describe('arrowsAt', () => {
  it('shows the move played and the better one where the game turned', () => {
    expect(shown(lost(), 3)).toEqual([['f6', 'costly'], ['Nc6', 'engine']]);
  });

  it('shows one move later what the opponent could answer, even when they missed it', () => {
    expect(shown(lost(), 4)).toEqual([['Nxe5', 'engine']]);
  });

  it('shows no arrow elsewhere in the game, nor an answer when no move lost it', () => {
    expect(shown(lost(), 2)).toEqual([]);
    expect(shown(lost(), 5)).toEqual([]);
    expect(shown(lost(true), 4)).toEqual([]);
  });
});
