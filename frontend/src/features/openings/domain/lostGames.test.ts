import { describe, expect, it } from 'vitest';
import analyses from '../../../../scripts/seeds/serious-analyses.json';
import seeds from '../../../../scripts/seeds/serious-games.json';
import type { Evaluation } from './diagnosis';
import type { FullGame } from './fullGame';
import type { AnalysedGame } from './habits';
import { lostGames, reasonBoxes } from './lostGames';
import { lossReason } from './lossReason';
import { turningPoint } from './turningPoint';
import type { GameScore } from './playedGame';

const evals = (...cps: number[]): Evaluation[] => cps.map((cp) => ({ cp }));
const white = (score: GameScore, plies: number): FullGame => ({ key: 'g', side: 'w', moves: Array.from({ length: plies }, (_, ply) => `m${ply}`), score, playedAt: '2026-12-01', initial: 600 });

describe('turningPoint', () => {
  it('is the last move played while the game still held, not the costliest one', () => {
    // Au 1er coup les Blancs lâchent +9 pour +1, et se tiennent encore ; au 3e, ils perdent.
    expect(turningPoint(white(0, 6), evals(900, 100, 100, 100, 100, -300, -300))).toMatchObject({ ply: 4, stillHeld: false });
  });

  it('is a drawn game only when the player was better: a draw saved from a level or lost position costs nothing', () => {
    expect(turningPoint(white(0.5, 4), evals(0, 0, 300, 0, 0))).toMatchObject({ ply: 2 });
    expect(turningPoint(white(0.5, 4), evals(0, 0, -300, 0, 0))).toBeNull();
  });

  it('says so when the game was lost while the position still held, on time for instance', () => {
    expect(turningPoint(white(0, 4), evals(0, 0, 0, 0, 0))).toMatchObject({ ply: 2, stillHeld: true });
  });

  it('gives nothing for a won game', () => {
    expect(turningPoint(white(1, 4), evals(0, 0, -300, 300, 300))).toBeNull();
  });
});

describe('lossReason, when the position still held at the end', () => {
  const level = evals(0, 0, 0, 0, 0);
  const reasonOf = (extra: Partial<FullGame>) => {
    const game = { ...white(0, 4), ...extra };
    return lossReason(game, level, turningPoint(game, level)!);
  };

  it('calls a game lost on time short on time, even from a long think', () => {
    expect(reasonOf({ onTime: true, clocks: [60000, 60000, 30000, 60000] })).toBe('clock');
  });

  it('is not an opening mistake when the player just left after a few moves', () => {
    expect(reasonOf({})).toBe('other');
  });
});

describe("lostGames, on PMG's 75 serious games", () => {
  const positionsOf = new Map(analyses.map(({ id, positions }) => [id, positions as Evaluation[]]));
  const games = seeds.map(
    (seed): AnalysedGame => ({
      game: { key: seed.id, side: seed.color === 'white' ? 'w' : 'b', moves: seed.moves.split(' '), clocks: seed.clocks, initial: seed.initial, increment: seed.increment, onTime: seed.termination === 'time', score: seed.score as GameScore, playedAt: seed.playedAt },
      positions: positionsOf.get(seed.id)!,
    }),
  );
  const lost = lostGames(games);
  const reasonOf = (id: string) => lost.find(({ game }) => game.key.startsWith(id))?.reason;

  it('gives each game not won one dot, in one box', () => {
    expect(lost).toHaveLength(34);
    expect(reasonBoxes(lost).flatMap((box) => box.games)).toHaveLength(34);
  });

  it('puts first the box that costs the most games, and the one without a clear reason last', () => {
    const boxes = reasonBoxes(lost).map(({ reason }) => reason);
    expect(boxes[0]).toBe('hanging');
    expect(boxes.at(-1)).toBe('other');
  });

  it('calls a game that turned in its first 12 moves an opening mistake, even when it ended in mate', () => {
    expect(reasonOf('123d44eb')).toBe('opening'); // 8…♘xe4 9.♕xf7#
  });

  it('calls a piece the opponent takes at once given away', () => {
    expect(reasonOf('5da236a7')).toBe('hanging'); // 25…♕xa3 26.♕xa3
  });

  it('calls material lost a few moves later a tactic, even when the player resigns on it', () => {
    expect(reasonOf('30f5a96e')).toBe('tactic'); // 26.♘h4 ♘d4+ 27.♔e3 ♘xb3
  });

  it('calls a mate left to the opponent a mate allowed', () => {
    expect(reasonOf('65f2c73c')).toBe('mate'); // 33.♗d5 ♘c7#
  });

  it('calls a mistake under a tenth of the clock short on time, whatever it gave away', () => {
    expect(reasonOf('6b584066')).toBe('clock'); // 75.♔h2, 7 secondes
  });
});
