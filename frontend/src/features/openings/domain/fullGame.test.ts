import { describe, expect, it } from 'vitest';
import type { Evaluation } from './diagnosis';
import { decisiveError, isSerious, type FullGame } from './fullGame';

// Coups quelconques : seule compte leur place, la règle ne rejoue pas la partie.
const game = (side: 'w' | 'b', score: 0 | 0.5 | 1, plies: number, extra: Partial<FullGame> = {}): FullGame => ({
  key: 'lichess:abc',
  side,
  moves: Array.from({ length: plies }, (_, ply) => `m${ply}`),
  score,
  playedAt: '2026-12-01',
  initial: 600,
  increment: 0,
  ...extra,
});
const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp, best: 'e2e4' }));

describe('isSerious', () => {
  it('counts a 10+0 or a 15+10 game as serious, not a 3+2 or a 5+5', () => {
    expect(isSerious({ initial: 600 })).toBe(true);
    expect(isSerious({ initial: 900 })).toBe(true);
    expect(isSerious({ initial: 180 })).toBe(false);
    expect(isSerious({ initial: 300 })).toBe(false);
    expect(isSerious({})).toBe(false);
  });
});

describe('decisiveError', () => {
  it('finds none in a won game', () => {
    expect(decisiveError(game('w', 1, 4), evals(0, 0, -600, -600, -600))).toBeNull();
  });

  it('is the biggest blunder played while the player still had 30 %', () => {
    // Blancs : 20 → -250 (gaffe), puis -250 → -900 (plus grosse perte, mais déjà sous 30 %).
    const error = decisiveError(game('w', 0, 6), evals(20, 20, 20, -250, -250, -900, -900));
    expect(error?.ply).toBe(2);
    expect(error?.played).toBe('m2');
    expect(error?.before).toBeGreaterThan(0.5);
    expect(error?.after).toBeLessThan(0.3);
  });

  it('is the move that let a won position go, not a bigger loss once the advantage was already gone', () => {
    // Blancs : +6 → +1 (90 % → 59 %) lâche le gain ; +0,5 → -4 (55 % → 19 %) coûte plus de points, mais trop tard.
    const error = decisiveError(game('w', 0, 8), evals(0, 600, 600, 100, 100, 50, 50, -400, -400));
    expect(error?.ply).toBe(2);
  });

  it('reads the chances from the side of the player', () => {
    // Noirs : -20 → +400 est sa gaffe ; la chute des Blancs à -400 ensuite n'est pas la sienne.
    expect(decisiveError(game('b', 0, 4), evals(0, -20, 400, -400, -400))?.ply).toBe(1);
  });

  it('finds none when the game was lost without a blunder while still in it', () => {
    expect(decisiveError(game('w', 0, 6), evals(0, -50, -100, -150, -200, -250, -300))).toBeNull();
  });

  it('ignores an analysis that does not match the game', () => {
    expect(decisiveError(game('w', 0, 4), evals(0, -600))).toBeNull();
  });

  it('gives the clock the player had and the time taken, the increment counted', () => {
    // 15+10 : après son premier coup il reste 900 s ; avant le deuxième il a donc 900 s, en joue 30 + 10 d'incrément.
    const clocks = [90000, 90000, 87000, 89000];
    const error = decisiveError(game('w', 0, 4, { initial: 900, increment: 10, clocks }), evals(0, 0, 0, -600, -600));
    expect(error).toMatchObject({ ply: 2, clockBefore: 90000, timeTaken: 4000 });
  });
});
