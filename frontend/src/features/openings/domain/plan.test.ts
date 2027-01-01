import { describe, expect, it } from 'vitest';
import type { Evaluation } from './diagnosis';
import type { AnalysedGame, HabitWeakPoint, WeakPoint } from './habits';
import type { Priority } from './priorities';
import { checkpoint, currentPlan, todayTask, weekCounts, weekItems, weekStart, type WeekCounts } from './plan';

const habit = (player: number): WeakPoint => ({ kind: 'habit', per100: 5, habit: { kind: 'won-lost', player, opponents: 0.12, reached: 120, per100: 5 } satisfies HabitWeakPoint });
const opening: WeakPoint = { kind: 'opening', per100: 1, priority: { side: 'b', path: ['d4', 'd5', 'Nc3'], games: 187, score: 0.47, average: 0.52, pointsToGain: 9 } satisfies Priority };
const counts = (partial: Partial<WeekCounts>): WeekCounts => ({ games: 0, checked: 0, converted: 0, reviewed: false, worked: false, ...partial });

const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp }));
const game = (index: number, lost: boolean): AnalysedGame => ({
  game: { key: `g${index}`, side: 'w', moves: ['a', 'b', 'c', 'd'], score: lost ? 0 : 1, playedAt: '2026-12-22', initial: 900 },
  positions: lost ? evals(0, 500, 500, -900, -900) : evals(0, 500, 500, 900, 900),
});

describe('weekStart', () => {
  it('starts the week on Monday', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
  });
});

describe('weekItems', () => {
  it('asks for 3 serious games each checked, 9 wins converted and a review, for the won-positions focus', () => {
    expect(weekItems('won-lost', counts({ games: 1, checked: 1, converted: 4 }), 27)).toEqual([
      { kind: 'games', done: 1, target: 3 },
      { kind: 'checks', done: 1, target: 3 },
      { kind: 'convert', done: 4, target: 9 },
      { kind: 'review', done: 0, target: 1 },
    ]);
  });

  it('asks to check every game played, beyond the 3', () => {
    expect(weekItems('won-lost', counts({ games: 5, checked: 4 }), 27)[1]).toEqual({ kind: 'checks', done: 4, target: 5 });
  });

  it('asks no more wins to convert than the player has let go, since each comes back once a week at most', () => {
    expect(weekItems('won-lost', counts({}), 5)[2]).toEqual({ kind: 'convert', done: 0, target: 5 });
  });

  it('asks to work the line of a weak-opening focus', () => {
    expect(weekItems('opening:b:d4 d5 Nc3', counts({ worked: true }), 0)[2]).toEqual({ kind: 'opening', done: 1, target: 1 });
  });
});

describe('checkpoint', () => {
  it('aims 5 points lower than the start, never below the 2000 level', () => {
    expect(checkpoint(0.22, []).target).toBeCloseTo(0.17);
    expect(checkpoint(0.16, []).target).toBeCloseTo(0.135);
  });

  it('measures after 15 serious games with at least 10 won positions', () => {
    const fifteen = Array.from({ length: 15 }, (_, index) => game(index, index < 2));
    expect(checkpoint(0.22, fifteen)).toMatchObject({ games: 15, passed: true });
    expect(checkpoint(0.22, fifteen.slice(0, 14))).toMatchObject({ share: null, passed: false });
  });

  it('is not passed when the share stays above the target', () => {
    const fifteen = Array.from({ length: 15 }, (_, index) => game(index, index < 4));
    expect(checkpoint(0.22, fifteen)).toMatchObject({ passed: false });
  });
});

describe('currentPlan', () => {
  const stored = { focus: 'won-lost', since: '2026-12-21', baseline: 0.22 };

  it('starts on the weak point #1, with its figure as the start', () => {
    expect(currentPlan(null, [habit(0.22), opening], null, '2026-12-21')).toEqual(stored);
  });

  it('keeps its focus until the checkpoint, even when another weak point goes first', () => {
    expect(currentPlan(stored, [opening, habit(0.2)], null, '2027-01-04')).toBe(stored);
  });

  it('starts again from the checkpoint figure once passed, on the same focus', () => {
    const passed = { games: 15, target: 0.17, share: 0.13, passed: true };
    expect(currentPlan(stored, [habit(0.2)], passed, '2027-01-18')).toEqual({ focus: 'won-lost', since: '2027-01-18', baseline: 0.13 });
  });

  it('ends a plan whose checkpoint is passed even when no weak point is left to follow it', () => {
    const passed = { games: 15, target: 0.17, share: 0.13, passed: true };
    expect(currentPlan(stored, [], passed, '2027-01-18')).toBeNull();
  });

  it('keeps a habit until its checkpoint, even when it drops under the weak-point bar for a while', () => {
    expect(currentPlan(stored, [opening], null, '2027-01-18')).toBe(stored);
  });

  it('a plan started weeks ago stays the week its line is worked, so that the work counts', () => {
    const line = { focus: 'opening:b:d4 d5 Nc3', since: '2026-12-01' };
    const worked = [{ side: 'b' as const, path: ['d4', 'd5', 'Nc3'], since: '2026-11-20', last: '2026-12-24' }];
    expect(currentPlan(line, [habit(0.22)], null, '2026-12-27', worked)).toBe(line);
    expect(currentPlan(line, [habit(0.22)], null, '2026-12-28', worked)?.focus).toBe('won-lost');
  });

  it('keeps a weak opening the week it was worked, then moves to the next weak point on Monday', () => {
    const line = { focus: 'opening:b:d4 d5 Nc3', since: '2026-12-21' };
    expect(currentPlan(line, [habit(0.22)], null, '2026-12-27')).toBe(line);
    expect(currentPlan(line, [habit(0.22)], null, '2026-12-28')).toEqual({ focus: 'won-lost', since: '2026-12-28', baseline: 0.22 });
  });
});

describe('weekCounts', () => {
  const played = (key: string, playedAt: string, positions?: Evaluation[]) => ({
    game: { key, side: 'w' as const, moves: ['a', 'b', 'c', 'd'], score: 0 as const, playedAt, initial: 900 },
    positions,
  });

  it("counts this week's games, and a game as checked once its cause is named or it had no decisive error", () => {
    const counts = weekCounts('won-lost', '2026-12-21', {
      games: [
        played('old', '2026-12-20'),
        played('named', '2026-12-21'),
        played('clean', '2026-12-22', evals(0, 50, 40, 30, 20)),
        played('blunder', '2026-12-22', evals(0, -900, -900, -900, -900)),
      ],
      causes: { named: 'clock' },
      convert: new Map([
        ['x', { box: 1, due: '2026-12-22', reviewedAt: '2026-12-21' }],
        ['y', { box: 1, due: '2026-12-20', reviewedAt: '2026-12-19' }],
      ]),
      reviewFinished: '2026-12-22',
      worked: [],
    });
    expect(counts).toEqual({ games: 3, checked: 2, converted: 1, reviewed: true, worked: false });
  });
});

describe('weekCounts, review session', () => {
  const reviewed = (reviewFinished?: string) => weekCounts('won-lost', '2026-12-21', { games: [], causes: {}, convert: new Map(), reviewFinished, worked: [] }).reviewed;

  it('a review session left before its end, or finished last week, does not tick the week', () => {
    expect(reviewed()).toBe(false);
    expect(reviewed('2026-12-20')).toBe(false);
    expect(reviewed('2026-12-21')).toBe(true);
  });
});

describe('weekCounts, worked line', () => {
  it('counts a weak opening worked again this week, though it was first worked long ago', () => {
    const counts = weekCounts('opening:b:d4 d5', '2026-12-21', {
      games: [], causes: {}, convert: new Map(),
      worked: [{ side: 'b', path: ['d4', 'd5'], since: '2026-10-01', last: '2026-12-22' }],
    });
    expect(counts.worked).toBe(true);
  });
});

describe('todayTask', () => {
  const items = (convert: number, review: number) => weekItems('won-lost', counts({ converted: convert, reviewed: review > 0 }), 27);

  it('brings the day’s conversion first, then the review, then nothing', () => {
    expect(todayTask(items(3, 0), 3, 15)).toBe('convert');
    expect(todayTask(items(3, 0), 0, 15)).toBe('review');
    expect(todayTask(items(9, 0), 3, 15)).toBe('review');
    expect(todayTask(items(3, 1), 0, 15)).toBe('done');
  });
});
