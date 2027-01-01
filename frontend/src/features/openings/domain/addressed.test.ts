import { describe, expect, it } from 'vitest';
import { addressesMistake } from './addressed';

describe('addressesMistake', () => {
  const mistake = ['e4', 'e5', 'Nf3', 'f6'];

  it('counts an opening mistake as done once another move is prepared on its position', () => {
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']])).toBe(true);
  });

  it('counts it too when the player prepares another move earlier in the game', () => {
    // La partie de PMG du 3…g6 : il a préparé 3…Nd4, et n'arrivera plus à l'erreur.
    const game = ['e4', 'c5', 'Nc3', 'Nc6', 'Bb5', 'g6', 'Nf3', 'Bg7', 'd4', 'cxd4'];
    expect(addressesMistake(game, [['e4', 'c5', 'Nc3', 'Nc6', 'Bb5', 'Nd4']])).toBe(true);
  });

  it('does not count a line that plays the mistake again, stops before it or answers another opponent move', () => {
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nf3', 'f6', 'Nxe5']])).toBe(false);
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nf3']])).toBe(false);
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nc3', 'Nc6']])).toBe(false);
  });
});
