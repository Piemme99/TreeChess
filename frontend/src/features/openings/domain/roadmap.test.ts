import { describe, expect, it } from 'vitest';
import type { Evaluation } from './diagnosis';
import type { AnalysedGame } from './habits';
import { closePlan, EMPTY_HISTORY, holdWeek, milestones, wonLostCurve } from './roadmap';

const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp }));
const game = (index: number, lost: boolean, playedAt = '2026-12-22'): AnalysedGame => ({
  game: { key: `g${index}`, side: 'w', moves: ['a', 'b', 'c', 'd'], score: lost ? 0 : 1, playedAt, initial: 900 },
  positions: lost ? evals(0, 500, 500, -900, -900) : evals(0, 500, 500, 900, 900),
});

describe('closePlan', () => {
  it('puts the plan that ends on the road travelled, with its start figure and the one its checkpoint measured', () => {
    const reached = { games: 15, target: 0.17, share: 0.13, passed: true };
    const history = closePlan(EMPTY_HISTORY, { focus: 'won-lost', since: '2026-12-21', baseline: 0.22 }, reached, '2027-01-18');
    expect(history.done).toEqual([{ focus: 'won-lost', since: '2026-12-21', until: '2027-01-18', baseline: 0.22, end: 0.13, passed: true }]);
  });
});

describe('holdWeek', () => {
  const done = [{ kind: 'games' as const, done: 3, target: 3 }, { kind: 'review' as const, done: 1, target: 1 }];

  it('holds a week once all its commitments are done, and counts it once', () => {
    const held = holdWeek(EMPTY_HISTORY, '2026-12-21', done);
    expect(held.held).toEqual(['2026-12-21']);
    expect(holdWeek(held, '2026-12-21', done)).toBe(held);
  });

  it('does not hold a week with a commitment left', () => {
    expect(holdWeek(EMPTY_HISTORY, '2026-12-21', [done[0], { kind: 'review', done: 0, target: 1 }]).held).toEqual([]);
  });
});

describe('wonLostCurve', () => {
  it('draws a point per 25 serious games, oldest first, leaving out the block not yet full', () => {
    const games = Array.from({ length: 60 }, (_, index) => game(index, index < 25 ? index % 2 === 0 : index % 5 === 0, index < 25 ? '2026-10-01' : '2026-12-01'));
    expect(wonLostCurve(games)).toEqual([
      { until: '2026-10-01', share: 13 / 25 },
      { until: '2026-12-01', share: 5 / 25 },
    ]);
  });
});

describe('milestones', () => {
  it('sets a step at every hundred above the rating, up to 2000', () => {
    expect(milestones(1672)).toEqual([1700, 1800, 1900, 2000]);
    expect(milestones(2010)).toEqual([]);
  });
});
