import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import table from '../../../shared/data/openings.json';
import type { OpeningTable } from '../../../shared/utils/openings';
import { buildOpeningTree } from '../domain/openingTree';
import { positionKey, type Repertoire, type RepertoireMove } from '../domain/repertoire';
import { visibleNodes } from './fold';
import { COMPACT_TAB, fitNames, layoutMap, NAME_DROP, NAME_SIZE, PILL_HEIGHT, TAB } from './mapLayout';
import { openingNames } from './openingNames';
import { buildRepertoireMap } from './repertoireMap';

function mapOf(...lines: string[]) {
  const moves = new Map<string, RepertoireMove[]>();
  for (const line of lines) {
    const chess = new Chess();
    for (const san of line.split(' ')) {
      const key = positionKey(chess.fen());
      const here = moves.get(key) ?? [];
      if (!here.some((move) => move.san === san)) moves.set(key, [...here, { san, source: 'habit', addedAt: '2026-01-01' }]);
      chess.move(san);
    }
  }
  const repertoire: Repertoire = { side: 'w', moves };
  return buildRepertoireMap(repertoire, buildOpeningTree([], 'w', 24), { toSettle: new Map(), priorities: [] });
}

/** Les noms écrits le long de lignes préparées, par coup. */
function written(...lines: string[]) {
  const names = openingNames(mapOf(...lines), table as OpeningTable);
  return Object.fromEntries([...names].flatMap(([key, { label }]) => (label ? [[key, label]] : [])));
}

describe('opening names on the tree', () => {
  it('an opening is named on the move that enters it, and only its new part is written further on', () => {
    expect(written('e4 c5 d4')).toEqual({ e4: "King's Pawn Game", 'e4 c5': 'Sicilian Defense', 'e4 c5 d4': 'Smith-Morra Gambit' });
  });

  it('a move that keeps the same opening repeats no name', () => {
    expect(Object.keys(written('e4 c5 d4 cxd4'))).not.toContain('e4 c5 d4 cxd4');
  });

  it('a position reached by another move order is named once, where it is drawn', () => {
    const names = written('d4 d5 c4', 'c4 d5 d4');
    expect(Object.values(names).filter((name) => name === "Queen's Gambit")).toHaveLength(1);
  });

  it.each([true, false])('a name touches neither a move nor another name (narrow tree: %s)', (compact) => {
    const root = mapOf('e4 c5 d4 cxd4 c3', 'e4 e5 Nf3 Nc6 d4', 'e4 e5 Nf3 d6 d4', 'e4 e5 Nf3 Nf6 Nxe5', 'e4 d5 exd5 Qxd5 Nc3', 'e4 c6 d4 d5 e5');
    const { nodes } = layoutMap(root, visibleNodes(root, 9, 0, { opened: new Set(), closed: new Set(), revealed: new Set() }), compact);
    const labels = new Map([...openingNames(root, table as OpeningTable)].flatMap(([key, { label }]) => (label ? [[key, label]] : [])));
    const names = fitNames(nodes, labels, compact ? COMPACT_TAB : TAB);
    const boxes = nodes.flatMap((node) => {
      const name = names.get(node.node.key);
      // 6,5 px par lettre en moyenne, à cette taille.
      return name ? [{ key: node.node.key, x: node.x + name.shift, y: node.y + NAME_DROP, half: name.text.length * 3.25 }] : [];
    });
    const touched = boxes.flatMap((box) => [
      ...nodes.filter((node) => node.node.key !== box.key && Math.abs(node.y - box.y) < (PILL_HEIGHT + NAME_SIZE) / 2 && Math.abs(node.x - box.x) < node.width / 2 + box.half).map((node) => `${box.key} / ${node.node.key}`),
      ...boxes.filter((other) => other !== box && Math.abs(other.y - box.y) < NAME_SIZE && Math.abs(other.x - box.x) < other.half + box.half).map((other) => `${box.key} / ${other.key}`),
    ]);
    expect(boxes.length).toBeGreaterThan(5);
    expect(touched).toEqual([]);
  });
});
