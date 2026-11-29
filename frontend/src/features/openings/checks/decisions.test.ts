import { describe, expect, it } from 'vitest';
import type { CheckedGame } from './checkedGame';
import type { PlayedGame } from '../domain/playedGame';
import { gamesToDecide, ignoredKeys } from './decisions';

const TODAY = '2026-02-10';

const checked = (id: number, playedAt: string, kind: 'left' | 'uncovered' | 'followed', asks = true): CheckedGame => ({
  id,
  key: String(id),
  game: { side: 'w', moves: ['e4', 'e5'], score: 0, playedAt },
  check: kind === 'followed' ? { kind, plies: 2 } : { kind, ply: 1, played: 'e5', planned: ['c5'], position: 'e4' },
  answered: [],
  asks,
});

const ids = (games: readonly CheckedGame[]) => games.map((game) => game.id);

describe('gamesToDecide', () => {
  it('leaves alone a move off the repertoire met once today, the player\'s as well as the opponent\'s', () => {
    expect(ids(gamesToDecide([checked(1, TODAY, 'left', false), checked(2, TODAY, 'uncovered', false)], new Set(), TODAY))).toEqual([]);
  });

  it('asks about a move played again today, naming the earlier games that played it, the latest first', () => {
    const lived = [checked(1, '2026-02-01', 'left', false), checked(2, TODAY, 'left')];

    expect(ids(gamesToDecide(lived, new Set(), TODAY))).toEqual([2, 1]);
  });

  it('lets go of what an earlier day left undecided until it comes back', () => {
    const lived = [checked(1, '2026-02-01', 'uncovered', false), checked(2, '2026-02-05', 'uncovered'), checked(3, TODAY, 'followed')];

    expect(ids(gamesToDecide(lived, new Set(), TODAY))).toEqual([]);
  });

  it('leaves out the games set aside and those that followed the repertoire', () => {
    const lived = [checked(1, '2026-02-01', 'left', false), checked(2, TODAY, 'followed'), checked(3, TODAY, 'left')];

    expect(ids(gamesToDecide(lived, new Set(['1', '3']), TODAY))).toEqual([]);
  });
});

describe('ignoredKeys', () => {
  const played = (key: string, playedAt: string): PlayedGame => ({ side: 'w', moves: ['e4'], score: 1, playedAt, key });

  it('keeps a game set aside before the Chess.com games arrived set aside once older Chess.com games come before it', () => {
    // Écartées avant Chess.com : les parties Lichess de rang 0 et 1, alors seules dans la liste.
    const games = [played('chesscom:old', '2024-03-01'), played('lichess:a', '2026-11-01'), played('chesscom:new', '2026-11-02'), played('lichess:b', '2026-11-03')];
    expect([...ignoredKeys([0, 1, 'chesscom:new'], games)]).toEqual(['lichess:a', 'lichess:b', 'chesscom:new']);
  });
});
