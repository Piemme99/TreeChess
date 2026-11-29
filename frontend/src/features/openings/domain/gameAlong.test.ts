import { describe, expect, it } from 'vitest';
import { gameAlong } from './gameAlong';

const game = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'];
const shown = (path: string[]) => gameAlong(game, 2, path).map(({ san, followed, next }) => `${san}${followed ? '+' : ''}${next ? '<' : ''}`);

describe('gameAlong', () => {
  it('shows the game from where the build starts, and the move the game played where the board stands', () => {
    expect(shown(['e4', 'c5'])).toEqual(['Nf3<', 'd6', 'd4', 'cxd4', 'Nxd4']);
    expect(shown(['e4', 'c5', 'Nf3', 'd6'])).toEqual(['Nf3+', 'd6+', 'd4<', 'cxd4', 'Nxd4']);
  });

  it('lets the board leave the game at its first other move', () => {
    expect(shown(['e4', 'c5', 'Nf3', 'Nc6', 'd4'])).toEqual(['Nf3+', 'd6', 'd4', 'cxd4', 'Nxd4']);
  });
});
