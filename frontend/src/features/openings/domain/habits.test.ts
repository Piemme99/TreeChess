import { describe, expect, it } from 'vitest';
import type { Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import { clockAtMove30, lastWonLost, rankWeakPoints, reachedWon, wonLostWeakPoint, wonPositions, type AnalysedGame } from './habits';
import type { Priority } from './priorities';

const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp }));
const game = (side: 'w' | 'b', score: 0 | 0.5 | 1, extra: Partial<FullGame> = {}): FullGame => ({
  key: 'lichess:abc',
  side,
  moves: ['m0', 'm1', 'm2', 'm3'],
  score,
  playedAt: '2026-12-01',
  initial: 600,
  increment: 0,
  ...extra,
});
const analysed = (side: 'w' | 'b', score: 0 | 0.5 | 1, cps: number[]): AnalysedGame => ({ game: game(side, score), positions: evals(...cps) });

describe('reachedWon', () => {
  it('counts a won position only once held two plies in a row', () => {
    expect(reachedWon(evals(0, 400, 0, 0, 0), 'w')).toBe(false);
    expect(reachedWon(evals(0, 400, 350, 0, 0), 'w')).toBe(true);
  });

  it("reads Black's won positions from Black's side", () => {
    expect(reachedWon(evals(0, -400, -350, 0, 0), 'b')).toBe(true);
    expect(reachedWon(evals(0, -400, -350, 0, 0), 'w')).toBe(false);
  });
});

describe('lastWonLost', () => {
  it('plays out the won position of the latest game lost from it, from the move it was held', () => {
    const lost = (key: string): AnalysedGame => ({ game: game('w', 0, { key }), positions: evals(0, 400, 400, -900, -900) });
    const kept: AnalysedGame = { game: game('w', 1, { key: 'kept' }), positions: evals(0, 400, 400, 900, 900) };
    expect(lastWonLost([lost('older'), lost('latest'), kept])).toEqual({ game: lost('latest').game, path: ['m0', 'm1'] });
  });
});

describe('wonPositions', () => {
  it("counts the opponents' won positions in the same games as the player's peers", () => {
    // Le joueur (Blancs) tient +3 puis perd : son adversaire a tenu une position gagnée à son tour et l'a convertie.
    // Puis l'adversaire (Blancs) tient +3 et convertit.
    const won = wonPositions([analysed('w', 0, [0, 400, 400, -900, -900]), analysed('b', 0, [0, 400, 400, 900, 900])]);
    expect(won.player).toEqual({ reached: 1, lost: 1, scores: [0] });
    expect(won.opponents).toEqual({ reached: 2, lost: 0, scores: [1, 1] });
  });
});

describe('wonLostWeakPoint', () => {
  const tally = (reached: number, lost: number) => ({ reached, lost, scores: [...Array(reached - lost).fill(1), ...Array(lost).fill(0)] });

  it('is a weak point when the player loses more won positions than their opponents, beyond noise', () => {
    // Les figures de PMG : 22 % contre 12 %, sur ~120 positions gagnées par camp.
    const weak = wonLostWeakPoint({ player: tally(120, 26), opponents: tally(120, 14) }, 200);
    expect(weak?.player).toBeCloseTo(0.22, 2);
    expect(weak?.opponents).toBeCloseTo(0.12, 2);
    expect(weak!.per100).toBeGreaterThan(0);
  });

  it('is no weak point when the gap is within noise', () => {
    expect(wonLostWeakPoint({ player: tally(12, 3), opponents: tally(12, 2) }, 40)).toBeNull();
  });

  it('says nothing under 10 won positions on either side', () => {
    expect(wonLostWeakPoint({ player: tally(9, 9), opponents: tally(30, 0) }, 40)).toBeNull();
  });
});

describe('clockAtMove30', () => {
  it("compares the clock the player has left after their 30th move with their opponents'", () => {
    const moves = Array.from({ length: 60 }, (_, ply) => `m${ply}`);
    // 10 minutes : après son 30e coup, Blancs (demi-coup 58) ont 2 min, Noirs (demi-coup 59) 6 min.
    const clocks = moves.map((_, ply) => (ply === 58 ? 12_000 : ply === 59 ? 36_000 : 30_000));
    const { player, opponents } = clockAtMove30([game('w', 1, { moves, clocks })]);
    expect(player).toEqual({ games: 1, share: 0.2 });
    expect(opponents).toEqual({ games: 1, share: 0.6 });
  });
});

describe('rankWeakPoints', () => {
  it('ranks a habit and a weak opening in one list by points to gain per 100 games', () => {
    const opening = { side: 'b', path: ['d4'], games: 40, score: 0.4, average: 0.5, pointsToGain: 4 } as Priority;
    const habit = { kind: 'won-lost', player: 0.22, opponents: 0.12, reached: 120, per100: 5 } as const;
    // L'ouverture coûte 4 points sur 400 parties récentes : 1 pour 100, après l'habitude à 5.
    expect(rankWeakPoints([habit], [opening], 400, 400).map((point) => [point.kind, point.per100])).toEqual([
      ['habit', 5],
      ['opening', 1],
    ]);
  });

  it('weighs a habit measured on serious games by their share of all the games played', () => {
    const opening = { side: 'b', path: ['d4'], games: 40, score: 0.4, average: 0.5, pointsToGain: 12 } as Priority;
    const habit = { kind: 'won-lost', player: 0.22, opponents: 0.12, reached: 120, per100: 5 } as const;
    // 80 % de blitz : l'habitude ne coûte plus que 1 point pour 100 parties, l'ouverture 3.
    expect(rankWeakPoints([habit], [opening], 400, 80).map((point) => [point.kind, point.per100])).toEqual([
      ['opening', 3],
      ['habit', 1],
    ]);
  });
});
