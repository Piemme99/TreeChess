import type { FullGame } from './fullGame';
import type { Side } from './playedGame';

/**
 * Lichess, sur toute la partie, arrêté après `ply` demi-coups, vu du côté du joueur : la partie elle-même pour une partie
 * Lichess, l'échiquier d'analyse chargé de ses coups pour une autre (Chess.com). Le joueur retrouve ce qui a mené là et
 * peut rejouer la suite contre l'ordinateur.
 */
export function lichessGameAt(game: Pick<FullGame, 'key' | 'side' | 'moves'>, ply: number): string {
  const colour = game.side === 'w' ? 'white' : 'black';
  const [source, id] = [game.key.slice(0, game.key.indexOf(':')), game.key.slice(game.key.indexOf(':') + 1)];
  if (source === 'lichess') return `https://lichess.org/${id}/${colour}#${ply}`;
  return analysisBoard(game.side, game.moves, ply);
}

/**
 * Lichess, sur la position qu'on regarde : dans `game`, la partie d'où elle vient, tant que la position y est,
 * même si la suite de `line` s'en écarte ; sinon
 * l'échiquier d'analyse chargé de `line`, arrêté après `ply` demi-coups.
 */
export function lichessAt(side: Side, line: readonly string[], ply: number, game?: { key?: string; moves: readonly string[] }): string {
  if (game && line.slice(0, ply).every((san, index) => game.moves[index] === san)) return lichessGameAt({ key: game.key ?? '', side, moves: [...game.moves] }, ply);
  return analysisBoard(side, line, ply);
}

function analysisBoard(side: Side, line: readonly string[], ply: number): string {
  const colour = side === 'w' ? 'white' : 'black';
  if (!line.length) return `https://lichess.org/analysis?color=${colour}`;
  // « # » couperait l'adresse : Lichess relit un coup sans ses marques d'échec et de mat.
  const moves = line.map((san) => encodeURIComponent(san.replace(/[+#]/g, ''))).join('_');
  return `https://lichess.org/analysis/pgn/${moves}?color=${colour}#${ply}`;
}
