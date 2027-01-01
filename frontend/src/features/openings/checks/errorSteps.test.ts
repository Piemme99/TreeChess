import { describe, expect, it } from 'vitest';
import type { Evaluation } from '../domain/diagnosis';
import type { FullGame } from '../domain/fullGame';
import { errorSteps, lichessUrl, stillReading } from './errorSteps';

const game = (id: string, score: 0 | 0.5 | 1): FullGame => ({
  key: `lichess:${id}`,
  side: 'w',
  moves: ['e4', 'e5', 'Qh5', 'Nc6'],
  initial: 600,
  increment: 0,
  score,
  playedAt: '2026-12-01',
});
// Les Blancs, mieux, donnent leur dame au troisième demi-coup.
const blundered: Evaluation[] = [{ cp: 30 }, { cp: 30 }, { cp: 200 }, { cp: -900 }, { cp: -900 }];

describe('errorSteps', () => {
  const games = new Map(['lost', 'won', 'drawn', 'pending', 'named'].map((id) => [`lichess:${id}`, game(id, id === 'won' ? 1 : id === 'drawn' ? 0.5 : 0)]));
  const analyses = new Map(['lost', 'won', 'drawn', 'named'].map((id) => [`lichess:${id}`, blundered]));
  const keys = ['lost', 'won', 'drawn', 'pending', 'named'].map((id) => `lichess:${id}`);

  it('asks about the decisive error of the new serious games not won, the latest first', () => {
    expect(errorSteps(keys, games, analyses, { 'lichess:named': 'clock' }).map((step) => step.key)).toEqual(['lichess:drawn', 'lichess:lost']);
  });

  it('makes no step for a game still being analysed, or one whose cause is named', () => {
    const asked = errorSteps(keys, games, analyses, { 'lichess:named': 'clock' }).map((step) => step.key);
    expect(asked).not.toContain('lichess:pending');
    expect(asked).not.toContain('lichess:named');
  });

  it('opens a Lichess game on Lichess at the position before the error', () => {
    const [step] = errorSteps(['lichess:lost'], games, analyses, {});
    expect(lichessUrl(step)).toBe('https://lichess.org/lost/white#2');
  });
});

describe('stillReading', () => {
  const games = new Map([game('lost', 0), game('won', 1)].map((g) => [g.key, g]));

  it('waits for a new game not won while this device analyses it, not for a won one', () => {
    expect(stillReading(['lichess:lost'], games, new Map(), { loaded: true, analysing: true })).toBe(true);
    expect(stillReading(['lichess:won'], games, new Map(), { loaded: true, analysing: true })).toBe(false);
  });

  it('does not wait on a device that cannot analyse', () => {
    expect(stillReading(['lichess:lost'], games, new Map(), { loaded: true, analysing: false })).toBe(false);
  });
});
