import { describe, expect, it } from 'vitest';
import type { MapNode } from '../tree/repertoireMap';
import { positionKey, type Repertoire } from '../domain/repertoire';
import { replayLine } from '../position/replay';
import { choiceOn, likelyReply, lineTo } from './flow';
import type { BacklogItem } from './queue';

const moves = (line: string) => line.split(' ').filter(Boolean);
/** Le répertoire des Blancs fait de ces lignes. */
const repertoire = (...lines: string[]): Repertoire => {
  const known = new Map<string, { san: string; source: 'habit'; addedAt: string }[]>();
  for (const line of lines.map(moves)) {
    replayLine(line).fens.slice(0, -1).forEach((fen, ply) => {
      const at = known.get(positionKey(fen)) ?? [];
      if (!at.some(({ san }) => san === line[ply])) known.set(positionKey(fen), [...at, { san: line[ply], source: 'habit', addedAt: '2026-01-01' }]);
    });
  }
  return { side: 'w', moves: known };
};
const point = (kind: BacklogItem['kind'], line: string, more: object = {}) => ({ kind, side: 'w', line: moves(line), shown: positionKey(replayLine(moves(line)).fens.at(-1)!), ...more }) as unknown as BacklogItem;
const choose = (item: BacklogItem, path: string, known = repertoire('e4 e5 Nf3'), target = item.line) => choiceOn(item, target, moves(path), known, []);

describe('backlog flow', () => {
  it('the opponent answers with the move most played at the player\'s level, and with the one met most often when Lichess is silent', () => {
    expect(likelyReply([{ san: 'c5', share: 0.3, mine: 9 }, { san: 'e5', share: 0.5, mine: 1 }, { san: 'a6', mine: 20 }])).toBe('e5');
    expect(likelyReply([{ san: 'c5', mine: 2 }, { san: 'e5', mine: 7 }])).toBe('e5');
    expect(likelyReply([{ san: 'c5', mine: 0 }])).toBeUndefined();
  });

  it('keeps the line up to the player\'s last move: the reply that played itself after it is not prepared', () => {
    const choice = choose(point('gap', 'e4 d5'), 'e4 d5 exd5 Qxd5');

    expect(choice.moves.map(({ san }) => san)).toEqual(['d5', 'exd5']);
    expect(choice.settles).toBe(true);
  });

  it('a point where nothing was played is passed, not prepared, even when its line is not in the repertoire', () => {
    const item = point('mistake', 'e4 c5 Nf3 d6');

    for (const path of ['e4 c5 Nf3 d6', 'e4 c5 Nf3', '']) expect(choose(item, path)).toMatchObject({ moves: [], settles: false });
  });

  it('playing the repertoire move again is enough to settle a mistake or a lapse', () => {
    for (const kind of ['mistake', 'settle'] as const) {
      expect(choose(point(kind, 'e4 e5', { step: { kind: 'left' } }), 'e4 e5 Nf3 Nc6')).toMatchObject({ moves: [], own: 'Nf3', settles: true });
    }
  });

  it('a weak opening is worked only when the repertoire receives something', () => {
    const item = point('weak', 'e4 e5');

    expect(choose(item, 'e4 e5 Nf3').settles).toBe(false);
    expect(choose(item, 'e4 e5 Nf3 Nc6 Bb5')).toMatchObject({ settles: true, moves: [{ san: 'Nc6' }, { san: 'Bb5' }] });
  });

  it('a weak opening shown after the player\'s own move is worked by answering any reply to it', () => {
    expect(choose(point('weak', 'e4'), 'e4 c5 Nf3')).toMatchObject({ own: 'Nf3', settles: true });
  });

  it('a move no longer played is kept by playing it; another move is added and leaves the question open', () => {
    const item = point('stopped', 'e4 e5', { move: { san: 'Nf3' } });

    expect(choose(item, 'e4 e5 Nf3')).toMatchObject({ moves: [], settles: true });
    expect(choose(item, 'e4 e5 Bc4')).toMatchObject({ moves: [{ san: 'Bc4' }], settles: false });
  });

  it('a line played elsewhere is added without settling the point', () => {
    expect(choose(point('gap', 'e4 d5'), 'e4 c5 Nf3')).toMatchObject({ moves: [{ san: 'c5' }, { san: 'Nf3' }], settles: false });
  });

  it('a move met without an answer is played on the board before the player chooses, in the repertoire\'s move order', () => {
    const shown = positionKey(replayLine(['Nf3', 'd5', 'd4']).fens[3]);
    const map = { path: ['d4', 'd5', 'Nf3'], position: shown, children: [] } as unknown as MapNode;
    const item = point('settle', 'Nf3 d5 d4', { step: { kind: 'uncovered', played: 'c5' } });

    expect(lineTo(item, map)).toEqual(['d4', 'd5', 'Nf3', 'c5']);
  });
});
