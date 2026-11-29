import { describe, expect, it } from 'vitest';
import { MATE_CP } from './diagnosis';
import { readEvalBar } from './evalBar';

describe('readEvalBar', () => {
  it('fills on the Lichess winning chances: a pawn up is a clear lead, not half the bar', () => {
    expect(readEvalBar({ cp: 0 }).white).toBe(0.5);
    expect(readEvalBar({ cp: 100 }).white).toBeCloseTo(0.59, 2);
    expect(readEvalBar({ cp: -500 }).white).toBeGreaterThan(0.1);
  });

  it('writes the lead without sign at the end of the side ahead, like Chess.com', () => {
    expect(readEvalBar({ cp: -120 })).toMatchObject({ label: '1.2', ahead: 'b' });
    expect(readEvalBar({ cp: 0 })).toMatchObject({ label: '0.0', ahead: 'w' });
    expect(readEvalBar({ cp: 1234 }).label).toBe('12');
  });

  it('a forced mate fills the whole bar for the side that mates', () => {
    expect(readEvalBar({ cp: -MATE_CP, mate: -3 })).toEqual({ white: 0, label: '#3', ahead: 'b' });
    expect(readEvalBar({ cp: MATE_CP, mate: 0 })).toEqual({ white: 1, label: '1-0', ahead: 'w' });
  });
});
