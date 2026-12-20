import { describe, expect, it } from 'vitest';
import { checkLabel, homeFocus, newGamesWait } from './hero';

describe('homeFocus', () => {
  it('puts the heaviest weak point on top, whatever waits in the review', () => {
    expect(homeFocus({ weakPoints: 2, linesDue: 5 })).toBe('weak');
  });

  it('puts the review on top when no weak point is proven', () => {
    expect(homeFocus({ weakPoints: 0, linesDue: 5 })).toBe('review');
  });

  it('says nothing is left with no weak point and no review due', () => {
    expect(homeFocus({ weakPoints: 0, linesDue: 0 })).toBe('done');
  });
});

describe('newGamesWait', () => {
  it('shows the new games when the Check has a decision or a decisive error to show, not for games alone', () => {
    expect(newGamesWait({ gamesToSettle: 0, errorsToSee: 0 })).toBe(false);
    expect(newGamesWait({ gamesToSettle: 1, errorsToSee: 0 })).toBe(true);
    expect(newGamesWait({ gamesToSettle: 0, errorsToSee: 1 })).toBe(true);
  });
});

describe('checkLabel', () => {
  it("counts what the Check will show, decisions to settle then decisive errors, never the day's games", () => {
    expect(checkLabel({ toSettle: 1, errors: 0 })).toBe('Check 1 to settle');
    expect(checkLabel({ toSettle: 0, errors: 2 })).toBe('Check 2 decisive errors');
    expect(checkLabel({ toSettle: 3, errors: 1 })).toBe('Check 3 to settle · 1 decisive error');
  });
});
