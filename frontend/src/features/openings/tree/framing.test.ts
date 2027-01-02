import { describe, expect, it } from 'vitest';
import { framed, type Box, type Framing, type Wanted } from './framing';

const size = { width: 800, height: 600 };
const bar = 44;
const node = (x: number, y: number): Box => ({ x, y: y - 20, width: 60, height: 40 });
const isIn = (box: Box, { x, y, k }: Framing) =>
  box.x * k + x >= 0 && (box.x + box.width) * k + x <= size.width && box.y * k + y >= 0 && (box.y + box.height) * k + y <= size.height - bar;

describe('framing a position on the repertoire map', () => {
  const start = { x: 0, y: 300, k: 0.9 };

  it.each([-1500, 1500])('the position opened is in view even when its path is taller than the map (%i)', (y) => {
    const target = node(500, y);
    const path: Box = { x: 0, y: Math.min(0, y) - 20, width: 600, height: 1540 };
    expect(isIn(target, framed(start, [path, target], size, bar, 0.9))).toBe(true);
  });

  it('the position opened is in view even when its next moves spread taller than the map', () => {
    const target = node(500, 0);
    const next: Box = { x: 500, y: -900, width: 180, height: 1800 };
    expect(isIn(target, framed({ ...start, y: -400 }, [next, next, target], size, bar, 0.9))).toBe(true);
  });

  it('the next moves are in view before the start of a line too long for the map', () => {
    const target = node(1500, 0);
    const next: Box = { x: 1500, y: -40, width: 180, height: 80 };
    const wanted: Wanted = [{ x: 0, y: -40, width: 1680, height: 80 }, next, target];
    expect(isIn(next, framed(start, wanted, size, bar, 0.9))).toBe(true);
  });

  it('the map does not move when the line opened is already in view', () => {
    const target = node(300, 0);
    expect(framed(start, [{ x: 30, y: -40, width: 400, height: 80 }, target], size, bar, 0.9)).toEqual(start);
  });
});
