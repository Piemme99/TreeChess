import { describe, expect, it } from 'vitest';
import { lichessAt, lichessGameAt } from './lichessLink';

describe('lichessGameAt', () => {
  it('opens a Lichess game on its own page, at the move', () => {
    expect(lichessGameAt({ key: 'lichess:abcd1234', side: 'b', moves: ['e4', 'c6'] }, 1)).toBe('https://lichess.org/abcd1234/black#1');
  });

  it("opens a Chess.com game whole on Lichess's analysis board, at the move, a mate included", () => {
    const game = { key: 'chesscom:987', side: 'w' as const, moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'] };
    expect(lichessGameAt(game, 4)).toBe('https://lichess.org/analysis/pgn/e4_e5_Bc4_Nc6_Qh5_Nf6_Qxf7?color=white#4');
  });
});

describe('lichessAt', () => {
  const game = { key: 'lichess:abcd1234', moves: ['e4', 'c6', 'd4', 'd5'] };

  it('opens the game a position comes from, at that position', () => {
    expect(lichessAt('b', ['e4', 'c6'], 2, game)).toBe('https://lichess.org/abcd1234/black#2');
  });

  it('opens the line on the analysis board once it leaves the game', () => {
    expect(lichessAt('b', ['e4', 'c6', 'Nf3'], 3, game)).toBe('https://lichess.org/analysis/pgn/e4_c6_Nf3?color=black#3');
  });

  it('opens the game again once the player steps back into it from another line', () => {
    expect(lichessAt('b', ['e4', 'c6', 'Nf3'], 2, game)).toBe('https://lichess.org/abcd1234/black#2');
  });

  it('keeps the moves that follow when the player stepped back in a line', () => {
    expect(lichessAt('w', ['e4', 'e5', 'Nf3'], 1)).toBe('https://lichess.org/analysis/pgn/e4_e5_Nf3?color=white#1');
  });

  it('opens an empty analysis board from the starting position', () => {
    expect(lichessAt('b', [], 0)).toBe('https://lichess.org/analysis?color=black');
  });
});
