import { describe, expect, it } from 'vitest';
import { checkLabel, homeHero } from './hero';

describe('homeHero', () => {
  it('puts the weak openings first on the first day, whatever else waits', () => {
    expect(homeHero({ firstDay: true, gamesToSettle: 3, errorsToSee: 0, linesDue: 5, weakToWork: 1 })).toBe('first');
  });

  it('puts the review first on the first day when every weak opening is already worked', () => {
    expect(homeHero({ firstDay: true, gamesToSettle: 0, errorsToSee: 0, linesDue: 5, weakToWork: 0 })).toBe('review');
  });

  it("puts the day's games first when one of them has something to settle, before the review", () => {
    expect(homeHero({ firstDay: false, gamesToSettle: 1, errorsToSee: 0, linesDue: 5, weakToWork: 1 })).toBe('games');
  });

  it("puts the day's games first when one of them has a decisive error to look at, even with nothing to settle", () => {
    expect(homeHero({ firstDay: false, gamesToSettle: 0, errorsToSee: 1, linesDue: 5, weakToWork: 1 })).toBe('games');
  });

  it("puts the review first once the day's games leave nothing to settle", () => {
    expect(homeHero({ firstDay: false, gamesToSettle: 0, errorsToSee: 0, linesDue: 5, weakToWork: 1 })).toBe('review');
  });

  it('falls back on the weak openings when nothing is to settle nor due', () => {
    expect(homeHero({ firstDay: false, gamesToSettle: 0, errorsToSee: 0, linesDue: 0, weakToWork: 1 })).toBe('work');
  });

  it('says nothing is left when every weak opening is worked and nothing is to settle nor due', () => {
    expect(homeHero({ firstDay: true, gamesToSettle: 0, errorsToSee: 0, linesDue: 0, weakToWork: 0 })).toBe('done');
  });
});

describe('checkLabel', () => {
  it("counts what the Check will show, decisions to settle then decisive errors, never the day's games", () => {
    expect(checkLabel({ toSettle: 1, errors: 0 })).toBe('Check 1 to settle');
    expect(checkLabel({ toSettle: 0, errors: 2 })).toBe('Check 2 decisive errors');
    expect(checkLabel({ toSettle: 3, errors: 1 })).toBe('Check 3 to settle · 1 decisive error');
  });
});
