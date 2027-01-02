import { describe, expect, it } from 'vitest';
import { recommendedMove } from './recommended';
import type { Candidate } from './useCandidates';

const move = (san: string, cp: number | undefined, rest: Partial<Candidate> = {}): Candidate => ({ san, cp, mine: 0, judgement: null, engine: false, ...rest });
const none = new Set<string>();

describe('the recommended move', () => {
  it('is the repertoire move as long as the engine does not mark it, even behind a better one', () => {
    const rows = [move('Nf3', 50, { share: 0.7, mine: 9 }), move('d4', 10, { share: 0.1 })];
    expect(recommendedMove(rows, 'w', new Set(['d4']))).toBe('d4');
    expect(recommendedMove([rows[0], { ...rows[1], judgement: 'inaccuracy' }], 'w', new Set(['d4']))).toBe('Nf3');
  });

  it('is the move the player is used to when it is as good as the others', () => {
    const rows = [move('d6', -40, { share: 0.5 }), move('Nc6', -45, { share: 0.3, mine: 12, mineScore: 0.5 })];
    expect(recommendedMove(rows, 'b', none)).toBe('Nc6');
  });

  it('is not a habit clearly behind the best move, nor a move played once or twice', () => {
    expect(recommendedMove([move('Nf3', 50, { share: 0.6 }), move('c3', 5, { share: 0.1, mine: 12, mineScore: 0.6 })], 'w', none)).toBe('Nf3');
    expect(recommendedMove([move('Nf3', 50, { share: 0.6 }), move('Nc3', 45, { share: 0.1, mine: 2, mineScore: 1 })], 'w', none)).toBe('Nf3');
  });

  it('is not a habit that loses more than it wins', () => {
    const rows = [move('g6', -20, { share: 0.3 }), move('c5', -40, { share: 0.1, mine: 6, mineScore: 0.25 })];
    expect(recommendedMove(rows, 'b', none)).toBe('g6');
  });

  it('is the one strong players play most when the player knows none, not the engine’s by a hair', () => {
    expect(recommendedMove([move('e6', -20, { share: 0.2 }), move('Nf6', -12, { share: 0.6 })], 'b', none)).toBe('Nf6');
  });

  it('is the engine’s move when nobody has been there', () => {
    expect(recommendedMove([move('a6', 30), move('Be7', 10)], 'b', none)).toBe('Be7');
  });

  it('is never the move that cost the player the game', () => {
    expect(recommendedMove([move('Qe2', 20, { mine: 8, mineScore: 0.6 }), move('Nf3', 25, { share: 0.4 })], 'w', none, 'Qe2')).toBe('Nf3');
  });
});
