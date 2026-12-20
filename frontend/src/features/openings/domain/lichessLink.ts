import type { FullGame } from './fullGame';

/**
 * Lichess, sur toute la partie, arrêté après `ply` demi-coups, vu du côté du joueur : la partie elle-même pour une partie
 * Lichess, l'échiquier d'analyse chargé de ses coups pour une autre (Chess.com). Le joueur retrouve ce qui a mené là et
 * peut rejouer la suite contre l'ordinateur.
 */
export function lichessGameAt(game: Pick<FullGame, 'key' | 'side' | 'moves'>, ply: number): string {
  const colour = game.side === 'w' ? 'white' : 'black';
  const [source, id] = [game.key.slice(0, game.key.indexOf(':')), game.key.slice(game.key.indexOf(':') + 1)];
  if (source === 'lichess') return `https://lichess.org/${id}/${colour}#${ply}`;
  // « # » couperait l'adresse : Lichess relit un coup sans ses marques d'échec et de mat.
  const moves = game.moves.map((san) => encodeURIComponent(san.replace(/[+#]/g, ''))).join('_');
  return `https://lichess.org/analysis/pgn/${moves}?color=${colour}#${ply}`;
}
