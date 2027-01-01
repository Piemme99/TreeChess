import { describe, expect, it } from 'vitest';
import { addressesMistake } from './addressed';

describe('addressesMistake', () => {
  const mistake = ['e4', 'e5', 'Nf3', 'f6'];

  it('counts an opening mistake as done once another move is prepared on its position', () => {
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']])).toBe(true);
  });

  it('does not count a line that plays the mistake again, stops before it or goes elsewhere', () => {
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nf3', 'f6', 'Nxe5']])).toBe(false);
    expect(addressesMistake(mistake, [['e4', 'e5', 'Nf3']])).toBe(false);
    expect(addressesMistake(mistake, [['e4', 'c5', 'Nf3', 'Nc6']])).toBe(false);
  });
});
