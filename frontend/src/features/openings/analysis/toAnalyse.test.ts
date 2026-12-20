import { describe, expect, it } from 'vitest';
import type { FullGame } from '../domain/fullGame';
import { analysisWindow, toAnalyse, usableAnalyses } from './toAnalyse';

const game = (id: string, initial: number, plies = 2): FullGame => ({
  key: `lichess:${id}`,
  side: 'w',
  moves: ['e4', 'e5', 'Nf3', 'Nc6'].slice(0, plies),
  initial,
  increment: 0,
  score: 0,
  playedAt: '2026-12-01',
});

describe('toAnalyse', () => {
  it('analyses the serious games still without an analysis, the newest first', () => {
    const games = [game('old', 600), game('blitz', 180), game('done', 900), game('new', 600)];
    expect(toAnalyse(games, new Map([['lichess:done', []]])).map((g) => g.key)).toEqual(['lichess:new', 'lichess:old']);
  });
});

describe('usableAnalyses', () => {
  it('redoes a game analysed with another engine setting, or for other moves', () => {
    const games = [game('same', 600), game('other', 600), game('longer', 600, 4)];
    const positions = [{ cp: 0 }, { cp: 10 }, { cp: 20 }];
    const usable = usableAnalyses(
      games,
      [
        { source: 'lichess', id: 'same', engine: 'sf/a', positions },
        { source: 'lichess', id: 'other', engine: 'sf/b', positions },
        { source: 'lichess', id: 'longer', engine: 'sf/a', positions },
      ],
      'sf/a',
    );
    expect([...usable.keys()]).toEqual(['lichess:same']);
  });
});

describe('analysisWindow', () => {
  it('reads the last 200 serious games of the last 12 months, and every one since the repertoire was born', () => {
    const dated = (id: string, playedAt: string, initial = 600) => ({ ...game(id, initial), playedAt });
    const old = Array.from({ length: 200 }, (_, index) => dated(`old${index}`, '2026-01-01'));
    const games = [dated('oldest', '2025-12-01'), ...old, dated('blitz', '2026-12-02', 180), dated('born', '2026-12-02'), dated('new', '2026-12-03')];
    const recent = analysisWindow(games, '2026-12-02', '2025-12-03').map((g) => g.key);
    expect(recent).toHaveLength(200);
    expect(recent).not.toContain('lichess:old1');
    expect(recent).not.toContain('lichess:blitz');
    expect(recent.slice(-2)).toEqual(['lichess:born', 'lichess:new']);
    // Un répertoire né il y a un an : toutes ses parties sérieuses, même au-delà de 200.
    expect(analysisWindow(games, '2026-01-01', '2025-12-03')).toHaveLength(202);
    // Un an plus tard, ces parties n'ont pas été relues en entier : seules restent celles d'après la naissance.
    expect(analysisWindow(games, '2026-12-02', '2026-12-02').map((g) => g.key)).toEqual(['lichess:born', 'lichess:new']);
  });
});
