import { describe, expect, it } from 'vitest';
import type { GameCheck } from './gameCheck';
import type { GameScore, PlayedGame } from './playedGame';
import { addWork, adherence, splitWorked, undoWork, worksOn } from './worked';

const game = (moves: string, playedAt: string, check: GameCheck) => ({ game: { side: 'b', moves: moves.split(' '), score: 1, playedAt } satisfies PlayedGame, check });
const left: GameCheck = { kind: 'left', ply: 3, played: 'Nf6', planned: ['d5'], position: '' };
const uncovered: GameCheck = { kind: 'uncovered', ply: 4, played: 'h4', planned: ['Nf3'], position: '' };

describe('adherence', () => {
  it('counts the games through the line since it was worked, followed or left by the opponent', () => {
    const checked = [
      game('d4 d5 c4 e6', '2026-01-02', left),
      game('d4 d5 c4 e6', '2026-01-10', { kind: 'followed', plies: 8 }),
      game('d4 d5 Nf3 Nf6', '2026-01-11', uncovered),
      game('d4 d5 c4 Nf6', '2026-01-12', left),
      game('e4 c6', '2026-01-12', left),
    ];

    expect(adherence(checked, { side: 'b', path: ['d4', 'd5'], since: '2026-01-05' })).toEqual({ games: 3, followed: 2 });
  });
});

describe('the day a line was worked', () => {
  const morra = { side: 'w' as const, path: ['e4', 'c5', 'd4'], since: '2026-08-09' };

  it("a line worked today counts as today's work, even when the last game is months old", () => {
    expect(addWork([], morra, '2027-01-01')).toEqual([{ ...morra, last: '2027-01-01' }]);
  });

  it('a line worked again keeps counting its games from the first work', () => {
    const [again] = addWork(addWork([], morra, '2026-08-10'), { ...morra, since: '2026-12-30' }, '2027-01-01');
    expect(again).toEqual({ ...morra, last: '2027-01-01' });
  });

  it('undoing the work of a line gives back its earlier work, or forgets it if there was none', () => {
    const before = addWork([], morra, '2026-08-10');
    expect(undoWork(addWork(before, morra, '2027-01-01'), morra, before)).toEqual(before);
    expect(undoWork(addWork([], morra, '2027-01-01'), morra, [])).toEqual([]);
  });
});

describe('splitWorked', () => {
  const caroKann = { side: 'w' as const, path: ['e4', 'c6', 'd4'], average: 0.58, score: 0.4 };
  const worked = [{ side: 'w' as const, path: ['e4', 'c6', 'd4'], since: '2026-11-17' }];
  const played = (count: number, playedAt: string, score: GameScore): PlayedGame[] =>
    Array.from({ length: count }, () => ({ side: 'w', moves: ['e4', 'c6', 'd4', 'd5'], score, playedAt }));

  it('takes a weak opening the player has worked off the things to do, however badly it went before', () => {
    expect(splitWorked([caroKann], worked, played(27, '2026-10-01', 0))).toEqual({ toWork: [], treated: [caroKann] });
  });

  it('brings a worked weak opening back once the games played since the work prove it weak again', () => {
    expect(splitWorked([caroKann], worked, played(20, '2026-12-01', 0))).toEqual({ toWork: [caroKann], treated: [] });
  });

  it('gives the place of a worked weak opening among the ones to do to the next one', () => {
    const sicilian = { side: 'w' as const, path: ['e4', 'c5', 'd4'], average: 0.58, score: 0.4 };
    const philidor = { side: 'w' as const, path: ['e4', 'e5', 'Nf3', 'd6', 'd4'], average: 0.58, score: 0.45 };
    expect(splitWorked([caroKann, sicilian, philidor], worked, [], 2)).toEqual({ toWork: [sicilian, philidor], treated: [caroKann] });
  });

  it('numbers the weak openings by points to gain, as the Roadmap does, not by worst score', () => {
    const sicilian = { side: 'w' as const, path: ['e4', 'c5', 'd4'], average: 0.58, score: 0.45 };
    const philidor = { side: 'w' as const, path: ['e4', 'e5', 'Nf3', 'd6', 'd4'], average: 0.58, score: 0.3 };
    const english = { side: 'b' as const, path: ['c4', 'e5'], average: 0.5, score: 0.2 };
    expect(splitWorked([sicilian, philidor, english], [], [], 2).toWork).toEqual([sicilian, philidor]);
  });

  it('leaves the weak openings nobody worked on to do', () => {
    const other = { side: 'b' as const, path: ['e4', 'c5', 'd4', 'cxd4'], average: 0.48, score: 0.4 };
    expect(splitWorked([other], worked, [])).toEqual({ toWork: [other], treated: [] });
  });
});

describe('worksOn', () => {
  const caroKann = { side: 'w' as const, path: ['e4', 'c6', 'd4'] };

  it('counts moves added further down a weak opening as working it, even from a position deep in its line', () => {
    expect(worksOn(caroKann, 'w', [['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4']])).toBe(true);
  });

  it('leaves a weak opening to do when the moves added stop before it, branch off it, or are for the other side', () => {
    expect(worksOn(caroKann, 'w', [['e4', 'c6']])).toBe(false);
    expect(worksOn(caroKann, 'w', [['e4', 'c6', 'Nc3', 'd5']])).toBe(false);
    expect(worksOn(caroKann, 'b', [['e4', 'c6', 'd4', 'd5']])).toBe(false);
  });
});
