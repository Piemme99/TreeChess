import { describe, expect, it } from 'vitest';
import openings from '../../../shared/data/openings.json';
import type { OpeningTable } from '../../../shared/utils/openings';
import { openingsOf, pointsOf } from './openings';
import type { BacklogItem } from './queue';

const table = openings as OpeningTable;
const point = (line: string, points: number, side = 'w') => ({ kind: 'gap', id: `${side} ${line}`, side, line: line.split(' '), points }) as unknown as BacklogItem;
const ITEMS = [point('e4 e6 d4 d5', 5), point('e4 c5 Nf3 d6', 4), point('e4 c5 c3', 3), point('e4 c5', 1, 'b')];

describe('backlog by opening', () => {
  it('counts what is left per opening and colour, variations together, the opening that costs the most in all first', () => {
    expect(openingsOf(ITEMS, table)).toEqual([
      { key: 'w Sicilian Defense', side: 'w', name: 'Sicilian Defense', left: 2 },
      { key: 'w French Defense', side: 'w', name: 'French Defense', left: 1 },
      { key: 'b Sicilian Defense', side: 'b', name: 'Sicilian Defense', left: 1 },
    ]);
  });

  it('gives every point by weight, or only those of the opening chosen', () => {
    expect(pointsOf(ITEMS, null, table)).toEqual(ITEMS);
    expect(pointsOf(ITEMS, 'w Sicilian Defense', table)).toEqual([ITEMS[1], ITEMS[2]]);
  });

  it('keeps a point in its opening when another move order to it turns out to be more played', () => {
    const before = { ...point('d4 Nf6 c4 e6', 2), id: 'gap moving' } as BacklogItem;
    const after = { ...before, line: 'c4 e6 d4 Nf6'.split(' ').slice(0, 2) } as BacklogItem;
    const [{ key }] = openingsOf([before], table);

    expect(pointsOf([ITEMS[0], after], key, table)).toEqual([after]);
  });

  it('goes on to the heaviest opening left once the chosen one is done', () => {
    expect(pointsOf([ITEMS[0], ITEMS[3]], 'w Sicilian Defense', table)).toEqual([ITEMS[0]]);
  });
});
