import { Chess } from 'chess.js';

export interface ReplayedLine {
  fens: string[];
  lastMove: { from: string; to: string } | null;
}

export function replayLine(path: readonly string[]): ReplayedLine {
  const chess = new Chess();
  const fens = [chess.fen()];
  let lastMove: ReplayedLine['lastMove'] = null;
  for (const san of path) {
    const { from, to } = chess.move(san);
    fens.push(chess.fen());
    lastMove = { from, to };
  }
  return { fens, lastMove };
}

/** La ligne entière sur laquelle on se trouve : `trail`, d'où l'on a reculé, tant que `path` en fait partie. */
export function lineThrough(path: readonly string[], trail: readonly string[]): readonly string[] {
  return trail.length > path.length && path.every((san, index) => trail[index] === san) ? trail : path;
}
