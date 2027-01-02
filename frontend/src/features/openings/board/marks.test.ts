import { describe, expect, it } from 'vitest';
import { squareAt, toggleMark } from './marks';

describe('toggleMark', () => {
  it('erases an arrow drawn a second time and keeps the other marks', () => {
    const circle = { from: 'e4', to: 'e4' };
    const arrow = { from: 'e4', to: 'e5' };

    expect(toggleMark([circle, arrow], arrow)).toEqual([circle]);
  });

  it('keeps two arrows drawn in opposite directions', () => {
    const there = { from: 'a1', to: 'a8' };
    const back = { from: 'a8', to: 'a1' };

    expect(toggleMark([there], back)).toEqual([there, back]);
  });
});

describe('squareAt', () => {
  it('finds the square under the pointer from either side of the board', () => {
    expect(squareAt(0.05, 0.95, false)).toBe('a1');
    expect(squareAt(0.05, 0.95, true)).toBe('h8');
    expect(squareAt(0.55, 0.55, false)).toBe('e4');
    expect(squareAt(0.55, 0.55, true)).toBe('d5');
  });

  it('draws nothing when the pointer leaves the board', () => {
    expect(squareAt(1.01, 0.5, false)).toBeNull();
    expect(squareAt(0.5, -0.01, false)).toBeNull();
  });
});
