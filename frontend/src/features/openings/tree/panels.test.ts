import { describe, expect, it } from 'vitest';
import { readPanels } from './panels';

describe('readPanels', () => {
  it('both panels are open until the player folds one', () => {
    expect(readPanels(null)).toEqual({ tree: true, moves: true });
    expect(readPanels('not json')).toEqual({ tree: true, moves: true });
  });

  it('a folded panel and the width given to the tree come back on the next visit', () => {
    expect(readPanels(JSON.stringify({ tree: true, moves: false, treeWidth: 420 }))).toEqual({ tree: true, moves: false, treeWidth: 420 });
  });
});
