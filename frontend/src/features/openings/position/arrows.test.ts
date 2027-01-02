import { describe, expect, it } from 'vitest';
import { costlyOf, relevantArrows, withExplored } from './arrows';

const planned = [
  { san: 'e4', games: 60 },
  { san: 'd4', games: 30 },
  { san: 'c4', games: 8 },
  { san: 'Nf3', games: 2 },
];

describe('relevantArrows', () => {
  it('keeps the three most played repertoire moves, thick by share', () => {
    const arrows = relevantArrows(planned, 100);
    expect(arrows.map((arrow) => arrow.san)).toEqual(['e4', 'd4', 'c4']);
    expect(arrows.map((arrow) => arrow.share)).toEqual([0.6, 0.3, 0.2]);
  });

  it('gives the first slot to the deviation', () => {
    const arrows = relevantArrows(planned, 100, 'g3');
    expect(arrows.map((arrow) => arrow.san)).toEqual(['g3', 'e4', 'd4']);
    expect(arrows[0]).toMatchObject({ kind: 'neutral', emphasis: true });
  });

  it('draws a move of medium weight when nothing was played', () => {
    expect(relevantArrows([{ san: 'e4', games: 0 }], 0)).toEqual([{ san: 'e4', kind: 'repertoire', share: 0.5 }]);
  });
});

describe('withExplored', () => {
  const sans = (arrows: ReturnType<typeof withExplored>) => arrows.map((arrow) => arrow.san);

  it("the recommended move takes the place of the least played repertoire move", () => {
    expect(sans(withExplored(relevantArrows(planned, 100), 'g3', null))).toEqual(['e4', 'd4', 'g3']);
  });

  it('the move that costs points stays on the board next to the recommended one', () => {
    const arrows = withExplored([...relevantArrows(planned.slice(0, 2), 100), { san: 'f3', kind: 'costly', share: 0.5 }], 'g3', null);
    expect(sans(arrows)).toEqual(['e4', 'f3', 'g3']);
  });

  it('a repertoire move that is recommended has one arrow, the orange one', () => {
    const arrows = withExplored(relevantArrows(planned.slice(0, 2), 100), 'e4', 'e4');
    expect(arrows.map((arrow) => [arrow.san, 'kind' in arrow && arrow.kind])).toEqual([
      ['d4', 'repertoire'],
      ['e4', 'recommended'],
    ]);
  });
});

describe('costlyOf', () => {
  it("an opponent's capture that cost points does not rule out taking back on the same square", () => {
    expect(costlyOf([{ san: 'exd5', kind: 'costly', share: 0.5, played: true }, { san: 'Qxd5', kind: 'costly', share: 0.5 }])).toEqual(['Qxd5']);
  });
});
