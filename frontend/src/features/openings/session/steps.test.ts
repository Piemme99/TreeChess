import { describe, expect, it } from 'vitest';
import type { CheckedGame } from '../checks/checkedGame';
import type { Judgement } from '../domain/judgement';
import type { PlayedGame } from '../domain/playedGame';
import { checkQueue, recallOf, SETTLE_AT_ONCE, sessionSteps, settledBy, settleFirst, type SessionStep } from './steps';

const deviation = (id: number, moves: string[], playedAt: string, kind: 'left' | 'uncovered' = 'left'): CheckedGame => ({
  id,
  key: String(id),
  game: { side: 'b', moves, score: 0, playedAt },
  check: { kind, ply: moves.length - 1, played: moves.at(-1)!, planned: ['d5'], position: moves.slice(0, -1).join(' ') },
  answered: [],
  asks: true,
});

describe('sessionSteps', () => {
  it('makes one step of the games that left a position the same way, the most frequent first', () => {
    const steps = sessionSteps([
      deviation(1, ['e4', 'c5', 'Bb5'], '2026-04-10', 'uncovered'),
      deviation(2, ['d4', 'Nf6'], '2026-04-09'),
      deviation(3, ['d4', 'Nf6'], '2026-04-10'),
    ]);

    expect(steps.map((step) => [step.path.join(' '), step.played, step.games.map((checked) => checked.id)])).toEqual([
      ['d4', 'Nf6', [3, 2]],
      ['e4 c5', 'Bb5', [1]],
    ]);
  });

  it('keeps apart two moves played at the same position', () => {
    const steps = sessionSteps([deviation(1, ['d4', 'Nf6'], '2026-04-10'), deviation(2, ['d4', 'e6'], '2026-04-09')]);

    expect(steps.map((step) => step.played)).toEqual(['Nf6', 'e6']);
  });

  it('leaves out the games that followed the repertoire', () => {
    const followed: CheckedGame = { ...deviation(1, ['d4', 'd5'], '2026-04-10'), check: { kind: 'followed', plies: 2 } };

    expect(sessionSteps([followed])).toEqual([]);
  });
});

describe('settleFirst', () => {
  const judged = (step: SessionStep, judgement: Judgement | null): SessionStep => ({ ...step, verdict: { judgement, best: 'd5', cp: new Map() } });
  const played = (moves: string[]): PlayedGame => ({ side: 'b', moves, score: 0, playedAt: '2026-03-01' });
  const lines = (steps: readonly SessionStep[]) => steps.map((step) => `${step.path.join(' ')} ${step.played}`);

  it('puts a deviation repeated in several games before a costlier one played once', () => {
    const [repeated, once] = sessionSteps([deviation(1, ['d4', 'e6'], '2026-04-10'), deviation(2, ['d4', 'e6'], '2026-04-09'), deviation(3, ['e4', 'e6'], '2026-04-10')]);

    expect(lines(settleFirst([judged(once, 'blunder'), judged(repeated, 'inaccuracy')], []))).toEqual(['d4 e6', 'e4 e6']);
  });

  it('between deviations played as often, puts the one the engine judges worse first', () => {
    const [a, b] = sessionSteps([deviation(1, ['d4', 'e6'], '2026-04-10'), deviation(2, ['e4', 'e6'], '2026-04-09')]);

    expect(lines(settleFirst([judged(a, 'inaccuracy'), judged(b, 'mistake')], []))).toEqual(['e4 e6', 'd4 e6']);
  });

  it('between equal deviations, puts first the line the player met most over the last months', () => {
    const steps = sessionSteps([deviation(1, ['c4', 'e5', 'g3', 'Nc6'], '2026-04-10'), deviation(2, ['d4', 'e6'], '2026-04-09')]);
    const recent = [played(['d4', 'd5']), played(['d4', 'Nf6']), played(['c4', 'e5', 'g3', 'Nf6'])];

    expect(lines(settleFirst(steps, recent))).toEqual(['d4 e6', 'c4 e5 g3 Nc6']);
  });

  it('never asks more than five decisions at once, however many games left the repertoire', () => {
    const many = sessionSteps(['a6', 'b6', 'c6', 'd6', 'e6', 'f6', 'g6'].map((move, id) => deviation(id, ['d4', move], '2026-04-10')));

    expect(settleFirst(many, [])).toHaveLength(SETTLE_AT_ONCE);
  });
});

describe('checkQueue', () => {
  const at = (side: 'w' | 'b', moves: string[], id: number): CheckedGame => {
    const base = deviation(id, moves, '2026-04-10');
    return { ...base, game: { ...base.game, side } };
  };
  const steps = sessionSteps([
    at('b', ['d4', 'Nf6'], 1), at('b', ['d4', 'Nf6'], 2), at('b', ['d4', 'Nf6'], 3),
    at('b', ['e4', 'c6'], 4), at('b', ['e4', 'c6'], 5),
    at('b', ['d4', 'e6'], 6),
    at('w', ['e4', 'c5', 'Bb5'], 7),
  ]);
  const queue = (side: 'w' | 'b') => checkQueue(steps, side).map((step) => `${step.side} ${step.path.join(' ')} ${step.played}`);

  it('keeps the moves played at one position next to each other, so the board stays put', () => {
    expect(queue('b').slice(0, 3)).toEqual(['b d4 Nf6', 'b d4 e6', 'b e4 c6']);
  });

  it('starts with the side being looked at, then the other', () => {
    expect(queue('b').at(-1)).toBe('w e4 c5 Bb5');
    expect(queue('w')[0]).toBe('w e4 c5 Bb5');
  });
});

describe('recallOf', () => {
  it('finds the move with any move of the repertoire, and says when the player plays the game\'s move again', () => {
    const step = { played: 'Bc4', planned: ['Bb5', 'd4'] };

    expect(['Bb5', 'd4', 'Bc4', 'Nc3'].map((san) => recallOf(step, san))).toEqual(['right', 'right', 'again', 'other']);
  });
});

describe('settledBy', () => {
  const [step] = sessionSteps([deviation(1, ['e4', 'c5', 'Bb5'], '2026-04-10', 'uncovered')]);
  const answer = { position: 'e4 c5 Bb5', san: 'Nc6', source: 'level' as const };
  const unexpected = { position: 'e4 c5', san: 'Bb5', source: 'habit' as const };

  it("a line added with the opponent's unexpected move and an answer settles it", () => {
    expect(settledBy(step, 'b', [unexpected, answer])).toBe(true);
  });

  it('another line added from the same position leaves it to settle', () => {
    expect(settledBy(step, 'b', [{ ...unexpected, san: 'Nc3' }])).toBe(false);
    expect(settledBy(step, 'w', [unexpected, answer])).toBe(false);
  });
});
