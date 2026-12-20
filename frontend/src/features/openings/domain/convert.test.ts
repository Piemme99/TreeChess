import { describe, expect, it } from 'vitest';
import type { Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import type { AnalysedGame } from './habits';
import { convertAnswered, convertToday, keepsWin, recentWonLost, slipOf, slipsOf } from './convert';
import type { ReviewState } from './review';

const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp }));
const analysed = (key: string, score: 0 | 0.5 | 1, cps: number[]): AnalysedGame => ({
  game: { key, side: 'w', moves: cps.slice(1).map((_, ply) => `m${ply}`), score, playedAt: '2026-12-01', initial: 600 } satisfies FullGame,
  positions: evals(...cps),
});
// Blancs tiennent +5 deux fois, lâchent un peu au 3e coup, puis tout au 5e.
const lostWin = (key: string) => analysed(key, 0, [0, 500, 500, 450, 400, 380, 380, -900, -900]);

describe('slipOf', () => {
  it('takes the costliest move the player made while still winning, in a game they lost', () => {
    expect(slipOf(lostWin('g'))).toMatchObject({ ply: 6, played: 'm6' });
  });

  it('gives nothing for a win lost little by little, without a blunder', () => {
    expect(slipOf(analysed('g', 0, [0, 500, 500, 400, 400, 300, 300, 200, 200]))).toBeNull();
  });

  it('needs the win held two plies in a row, as for the habit', () => {
    // +5 une seule fois, après une gaffe adverse, puis lâché : pas une position gagnée tenue.
    expect(slipOf(analysed('g', 0, [0, 0, 500, -900, -900]))).toBeNull();
  });

  it('gives nothing for a game that was not lost', () => {
    expect(slipOf({ ...lostWin('g'), game: { ...lostWin('g').game, score: 0.5 } })).toBeNull();
  });
});

describe('convertToday', () => {
  const slips = slipsOf(['a', 'b', 'c', 'd', 'e'].map(lostWin));

  it('brings 3 positions a day, from the latest game', () => {
    expect(convertToday(slips, new Map(), '2026-12-20').positions.map(({ game }) => game.key)).toEqual(['e', 'd', 'c']);
  });

  it('counts the positions already done today; a win let go comes back the next day, a win kept a week later', () => {
    let state: ReviewState = new Map();
    state = convertAnswered(state, 'e', false, '2026-12-20');
    state = convertAnswered(state, 'd', true, '2026-12-20');
    expect(convertToday(slips, state, '2026-12-20')).toMatchObject({ done: 2, positions: [{ game: { key: 'c' } }] });
    expect(convertToday(slips, state, '2026-12-21').positions.map(({ game }) => game.key)).toEqual(['e', 'c', 'b']);
    expect(convertToday(slips, state, '2026-12-27').positions.map(({ game }) => game.key)).toEqual(['e', 'd', 'c']);
  });
});

describe('keepsWin', () => {
  it("keeps the win with the engine's move, or any move that leaves the position won", () => {
    expect(keepsWin('Qd8', 'Qd8', 0.6)).toBe(true);
    expect(keepsWin('Rd1', 'Qd8', 0.8)).toBe(true);
    expect(keepsWin('Rd1', 'Qd8', 0.6)).toBe(false);
  });
});

describe('recentWonLost', () => {
  it('reads the share of won positions lost on the last 50 games, and says nothing under 10 of them', () => {
    const kept = (key: string) => analysed(key, 1, [0, 500, 500, 900, 900]);
    const old = Array.from({ length: 60 }, (_, index) => lostWin(`old${index}`));
    const recent = Array.from({ length: 50 }, (_, index) => (index < 5 ? lostWin(`r${index}`) : kept(`r${index}`)));
    expect(recentWonLost([...old, ...recent])).toBeCloseTo(0.1);
    expect(recentWonLost(recent.slice(0, 9))).toBeNull();
  });
});
