import { describe, expect, it } from 'vitest';
import { relevantArrows, withExplored } from './arrows';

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

  it("the engine's move takes the place of the least played repertoire move", () => {
    expect(sans(withExplored(relevantArrows(planned, 100), 'g3', null))).toEqual(['e4', 'd4', 'g3']);
  });

  it('the move that costs points stays on the board next to the engine', () => {
    const arrows = withExplored([...relevantArrows(planned.slice(0, 2), 100), { san: 'f3', kind: 'costly', share: 0.5 }], 'g3', null);
    expect(sans(arrows)).toEqual(['e4', 'f3', 'g3']);
  });

  it('a move of the repertoire that is also the best one keeps its single green arrow', () => {
    expect(withExplored(relevantArrows(planned.slice(0, 1), 60), 'e4', 'e4')).toEqual(relevantArrows(planned.slice(0, 1), 60));
  });
});
