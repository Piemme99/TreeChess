import { describe, expect, it } from 'vitest';
import type { PlayedGame } from '../domain/playedGame';
import { habitsAt } from './useBuilder';

const game = (line: string, score: number) => ({ side: 'w', moves: line.split(' '), score, playedAt: '2026-04-01' }) as PlayedGame;

describe('the "You" column', () => {
  it('counts every game of the player that reached the position, whatever the move order', () => {
    const games = [game('d4 d5 Nf3 Nf6 c4 e6', 1), game('Nf3 Nf6 d4 d5 c4 c6', 0), game('d4 Nf6 Nf3 d5 Bf4 e6', 1), game('d4 d5 Nf3 e6 c4 Nf6', 1)];
    const { mine, minePoints } = habitsAt(games, ['d4', 'd5', 'Nf3', 'Nf6']);

    expect([...mine]).toEqual([['c4', 2], ['Bf4', 1]]);
    expect(minePoints.get('c4')).toBe(1);
  });
});
