import { describe, expect, it } from 'vitest';
import type { Evaluation } from './diagnosis';
import { reachedWon } from './habits';

const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp }));

describe('reachedWon', () => {
  it('counts a won position only once held two plies in a row', () => {
    expect(reachedWon(evals(0, 400, 0, 0, 0), 'w')).toBe(false);
    expect(reachedWon(evals(0, 400, 350, 0, 0), 'w')).toBe(true);
  });

  it("reads Black's won positions from Black's side", () => {
    expect(reachedWon(evals(0, -400, -350, 0, 0), 'b')).toBe(true);
    expect(reachedWon(evals(0, -400, -350, 0, 0), 'w')).toBe(false);
  });
});
