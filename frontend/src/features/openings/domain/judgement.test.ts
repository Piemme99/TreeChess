import { describe, expect, it } from 'vitest';
import { judgeAmong, judgeMove } from './judgement';

describe('judgeMove', () => {
  it('lets an even move pass', () => {
    expect(judgeMove(30, 10, 'w')).toBeNull();
  });

  it('grades what the mover gives away, like Lichess', () => {
    expect(judgeMove(0, -60, 'w')).toBe('inaccuracy');
    expect(judgeMove(0, -120, 'w')).toBe('mistake');
    expect(judgeMove(0, -300, 'w')).toBe('blunder');
  });

  it('reads the evaluation from the side of the mover', () => {
    expect(judgeMove(0, 300, 'b')).toBe('blunder');
    expect(judgeMove(0, 300, 'w')).toBeNull();
  });
});

describe('judgeAmong', () => {
  it('never marks the best of the moves, and grades the others against it', () => {
    // Morra, 7…e6 : la position évaluée seule à +3,2, son meilleur coup Nb5 à +2,1.
    const moves = [40, 30, 210, 70, 40, -20];
    expect(moves.map((cp) => judgeAmong(cp, moves, 'w'))).toEqual(['mistake', 'blunder', null, 'mistake', 'mistake', 'blunder']);
  });

  it('takes the lowest evaluation as the best move for Black', () => {
    expect([-210, -40].map((cp) => judgeAmong(cp, [-210, -40], 'b'))).toEqual([null, 'mistake']);
  });
});
