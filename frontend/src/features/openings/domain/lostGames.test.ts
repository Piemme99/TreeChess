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

describe('lossReason, in the first 12 moves', () => {
  /** Une partie égale jusqu'au coup `ply`, puis à `cp` pour le joueur. */
  const reasonOf = (side: 'w' | 'b', line: string, ply: number, cp: number, best: string, reply: string) => {
    const moves = line.split(' ');
    const positions = Array.from({ length: moves.length + 1 }, (_, at): Evaluation => ({ cp: at > ply ? (side === 'w' ? cp : -cp) : 0, best: at === ply ? best : at === ply + 1 ? reply : undefined }));
    const game: FullGame = { key: 'g', side, moves, score: 0, playedAt: '2026-05-30', initial: 600 };
    return lossReason(game, positions, turningPoint(game, positions)!);
  };
  const quiet = 'd4 d5 Nf3 Bf5 c4 c6 cxd5 cxd5 Qb3 Qc7 Nc3 e6 Bf4 Qb6 Qxb6 axb6';

  it('calls a piece the player forgets to take back a missed threat, not an opening mistake', () => {
    // La partie de PMG du 30 mai : 10…♗xf3 11.♗xc6+ ♗xc6, au lieu de 11.gxf3.
    const line = 'e4 c5 d4 cxd4 c3 d5 exd5 Qxd5 cxd4 Nc6 Nf3 Bg4 Nc3 Qd8 Bb5 e6 O-O Be7 Qa4 Bxf3 Bxc6+ Bxc6 Qc2 Nf6 Rd1 O-O Bg5 h6';
    expect(reasonOf('w', line, 20, -445, 'g2f3', 'f3c6')).toBe('tactic');
  });

  it('calls a weak early move an opening mistake', () => {
    expect(reasonOf('b', quiet, 5, -80, 'e7e6', 'c4d5')).toBe('opening');
  });

  it('never calls a blunder an opening mistake, even when no material falls at once', () => {
    expect(reasonOf('b', quiet, 5, -300, 'e7e6', 'c4d5')).toBe('other');
  });

  it('calls a blunder the player resigns on a missed threat', () => {
    // La partie de PMG du 2 septembre : 5…d6 6.♕a4+ prend le fou b4.
    expect(reasonOf('b', 'c4 e5 e3 Nf6 Nc3 Bb4 Nd5 Nxd5 cxd5 d6 Qa4+', 9, -282, 'c7c6', 'd1a4')).toBe('tactic');
  });

  it('does not call a win let go into a draw a missed threat when no material fell', () => {
    // Gain à +9, puis pat ou répétition : la partie s'arrête là, mais rien n'a été pris.
    const game: FullGame = { key: 'g', side: 'w', moves: 'd4 d5 Nf3 Nf6 Ng1 Ng8'.split(' '), score: 0.5, playedAt: '2026-05-30', initial: 600 };
    const positions = evals(900, 900, 900, 900, 900, 0, 0);
    expect(lossReason(game, positions, turningPoint(game, positions)!)).toBe('other');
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

  it('calls a mate allowed in the first 12 moves a mate allowed, not an opening mistake', () => {
    expect(reasonOf('123d44eb')).toBe('mate'); // 8…♘xe4 9.♕xf7#
  });

  it('calls a piece the opponent takes at once given away', () => {
    expect(reasonOf('5da236a7')).toBe('hanging'); // 25…♕xa3 26.♕xa3
  });

  it('calls material lost a few moves later a missed threat, even when the player resigns on it', () => {
    expect(reasonOf('30f5a96e')).toBe('tactic'); // 26.♘h4 ♘d4+ 27.♔e3 ♘xb3
  });

  it('calls a mate left to the opponent a mate allowed', () => {
    expect(reasonOf('65f2c73c')).toBe('mate'); // 33.♗d5 ♘c7#
  });

  it('calls a mistake under a tenth of the clock short on time, whatever it gave away', () => {
    expect(reasonOf('6b584066')).toBe('clock'); // 75.♔h2, 7 secondes
  });
});
