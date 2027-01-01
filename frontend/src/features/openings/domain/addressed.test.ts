import { describe, expect, it } from 'vitest';
import { replayLine } from '../position/replay';
import { addressesMistake } from './addressed';
import type { Side } from './playedGame';
import { positionKey } from './repertoire';

/** Le répertoire reçoit le dernier coup de `line`. */
const prepares = (mistake: string, side: Side, line: string) => {
  const moves = mistake.split(' ');
  const path = line.split(' ');
  const position = positionKey(replayLine(path.slice(0, -1)).fens.at(-1)!);
  return addressesMistake(moves, replayLine(moves).fens, side, [{ position, san: path.at(-1)!, source: 'habit' }]);
};

describe('addressesMistake', () => {
  it('counts an opening mistake as done once another move is prepared on its position', () => {
    expect(prepares('e4 e5 Nf3 f6', 'b', 'e4 e5 Nf3 Nc6')).toBe(true);
  });

  it('counts it too when the player prepares another move earlier in the game', () => {
    // La partie de PMG du 3…g6 : il a préparé 3…Nd4.
    expect(prepares('e4 c5 Nc3 Nc6 Bb5 g6 Nf3 Bg7 d4 cxd4', 'b', 'e4 c5 Nc3 Nc6 Bb5 Nd4')).toBe(true);
  });

  it('counts it when the repertoire reaches the position by another move order', () => {
    expect(prepares('c4 Nf6 d4 e6 Bg5', 'w', 'd4 Nf6 c4 e6 Nc3')).toBe(true);
  });

  it('does not count the mistake itself, nor an answer to another opponent move', () => {
    expect(prepares('e4 e5 Nf3 f6', 'b', 'e4 e5 Nf3 f6')).toBe(false);
    expect(prepares('e4 e5 Nf3 f6', 'b', 'e4 e5 Nc3 Nc6')).toBe(false);
  });
});
