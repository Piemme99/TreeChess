import { describe, expect, it } from 'vitest';
import { readTreeSize } from './treeSize';

describe('readTreeSize', () => {
  it('the tree is a miniature until the player picks another size', () => {
    expect(readTreeSize(null)).toBe('mini');
    expect(readTreeSize('sideways')).toBe('mini');
  });

  it('the size the player picked comes back on the next visit', () => {
    expect(readTreeSize('full')).toBe('full');
    expect(readTreeSize('hidden')).toBe('hidden');
  });
});
