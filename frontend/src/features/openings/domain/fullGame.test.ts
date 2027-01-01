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

  it('is the move where the game turned, the one Points lost shows, not a costlier one before it', () => {
    // Blancs : +6 → +1 (90 % → 59 %) lâche le gain, mais la partie tient encore ; +0,5 → -4 (55 % → 19 %) la perd.
    const error = decisiveError(game('w', 0, 8), evals(0, 600, 600, 100, 100, 50, 50, -400, -400));
    expect(error).toMatchObject({ ply: 6, played: 'm6' });
  });

  it('finds none in a draw the player was never better in', () => {
    expect(decisiveError(game('w', 0.5, 4), evals(0, 0, 0, -600, 0))).toBeNull();
  });

  it('reads the chances from the side of the player', () => {
    // Noirs : -20 → +400 est sa gaffe ; lue du côté des Blancs, ce serait un gain.
    expect(decisiveError(game('b', 0, 4), evals(0, -20, 400, 400, 500))?.ply).toBe(1);
  });

  it('finds none when the game was lost little by little, without a blunder where it turned', () => {
    expect(decisiveError(game('w', 0, 6), evals(0, -50, -100, -150, -200, -250, -300))).toBeNull();
  });

  it('finds none when the position still held at the end, as in a game lost on time', () => {
    // Blancs : le gain (+6) lâché pour l'égalité, puis la pendule tombe sur une position qui tient.
    expect(decisiveError(game('w', 0, 4, { onTime: true }), evals(0, 600, 600, 0, 0))).toBeNull();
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
