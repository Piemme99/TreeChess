import { describe, expect, it } from 'vitest';
import { emphasisOf } from './fold';

describe('where the map puts the eye', () => {
  const selected = 'e4 b6 d4 Bb7';

  it('the path from the start to the selected position stands out', () => {
    expect(['', 'e4', 'e4 b6', 'e4 b6 d4', selected].map((key) => emphasisOf(key, selected))).toEqual(['trail', 'trail', 'trail', 'trail', 'trail']);
  });

  it('the moves from the selected position stay clear, the ones after them fade', () => {
    expect(emphasisOf('e4 b6 d4 Bb7 Bd3', selected)).toBe('next');
    expect(emphasisOf('e4 b6 d4 Bb7 Bd3 e6', selected)).toBe('faded');
  });

  it('another line fades, even one leaving the path just before the selected position', () => {
    expect(emphasisOf('e4 e5', selected)).toBe('faded');
    expect(emphasisOf('e4 b6 d4 e6', selected)).toBe('faded');
  });

  it('at the start nothing fades', () => {
    expect(emphasisOf('e4 e5 Nf3', '')).toBe('plain');
  });
});
