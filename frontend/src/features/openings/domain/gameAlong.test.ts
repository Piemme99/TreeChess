import { describe, expect, it } from 'vitest';
import { draftAlongGame, gameAlong } from './gameAlong';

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

describe('draftAlongGame', () => {
  const lines = (draft: { path: readonly string[] }[]) => draft.map(({ path }) => path.join(' '));

  it('plays the game up to the clicked move into the line, without repeating what the line already has', () => {
    const draft = [{ path: ['e4', 'c5', 'Nf3'], source: 'level' as const }];
    expect(lines(draftAlongGame(draft, game, 2, 6))).toEqual(['e4 c5 Nf3', 'e4 c5 Nf3 d6', 'e4 c5 Nf3 d6 d4', 'e4 c5 Nf3 d6 d4 cxd4']);
  });

  it('adds nothing for a move already in the line, or before where the build starts', () => {
    const draft = [{ path: ['e4', 'c5', 'Nf3'], source: 'level' as const }];
    expect(draftAlongGame(draft, game, 2, 3)).toEqual(draft);
    expect(draftAlongGame(draft, game, 2, 1)).toEqual(draft);
  });
});
