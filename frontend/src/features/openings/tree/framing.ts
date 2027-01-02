export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Framing {
  x: number;
  y: number;
  k: number;
}

/** Ce qu'il faut montrer, du plus large au plus important ; la dernière boîte (le nœud visé) est toujours dans le cadre. */
export type Wanted = readonly [Box, ...Box[]];

const MARGIN = 24;

/**
 * Montre le chemin vers un nœud en bougeant le moins possible : on dézoome jusqu'à `floor` s'il le faut, puis on décale
 * juste assez. Ce qui ne tient pas cède la place à la boîte suivante : le chemin aux coups suivants, eux au nœud.
 */
export function framed(current: Framing, wanted: Wanted, size: Size, bar: number, floor: number): Framing {
  const room = { width: size.width - 2 * MARGIN, height: size.height - 2 * MARGIN - bar };
  const [whole] = wanted;
  const k = Math.max(Math.min(current.k, room.width / whole.width, room.height / whole.height), Math.min(floor, current.k));
  const f = k / current.k;
  const centred = { x: size.width / 2 - (size.width / 2 - current.x) * f, y: size.height / 2 - (size.height / 2 - current.y) * f };
  return {
    k,
    x: shifted(centred.x, k, wanted.map((box) => [box.x, box.width]), room.width, 'end'),
    y: shifted(centred.y, k, wanted.map((box) => [box.y, box.height]), room.height, 'target'),
  };
}

/**
 * Le décalage d'un axe. Quand le chemin entier ne tient pas : en largeur on garde sa fin, où sont les coups suivants ;
 * en hauteur le nœud peut être à n'importe quel bout, on le centre s'il était hors du cadre.
 */
function shifted(offset: number, k: number, spans: readonly (readonly [number, number])[], available: number, short: 'end' | 'target'): number {
  const inside = (from: number, [start, length]: readonly [number, number]) => {
    const low = start * k + from;
    const high = low + length * k;
    if (low < MARGIN) return from + MARGIN - low;
    return high > MARGIN + available ? from - (high - MARGIN - available) : from;
  };
  const target = spans[spans.length - 1];
  const [start, length] = spans[0];
  let result = offset;
  if (length * k > available) {
    if (short === 'end') result = MARGIN + available - (start + length) * k;
    else if (inside(offset, target) !== offset) result = MARGIN + available / 2 - (target[0] + target[1] / 2) * k;
  }
  for (const span of spans) if (span[1] * k <= available) result = inside(result, span);
  return result;
}
