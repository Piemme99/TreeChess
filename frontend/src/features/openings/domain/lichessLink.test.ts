import { describe, expect, it } from 'vitest';
import { lichessGameAt } from './lichessLink';

describe('lichessGameAt', () => {
  it('opens a Lichess game on its own page, at the move', () => {
    expect(lichessGameAt({ key: 'lichess:abcd1234', side: 'b', moves: ['e4', 'c6'] }, 1)).toBe('https://lichess.org/abcd1234/black#1');
  });

  it("opens a Chess.com game whole on Lichess's analysis board, at the move, a mate included", () => {
    const game = { key: 'chesscom:987', side: 'w' as const, moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'] };
    expect(lichessGameAt(game, 4)).toBe('https://lichess.org/analysis/pgn/e4_e5_Bc4_Nc6_Qh5_Nf6_Qxf7?color=white#4');
  });
});
