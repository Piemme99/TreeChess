import type { AddedMove } from './addition';
import type { Side } from './playedGame';
import { positionKey } from './repertoire';

/** Les parties perdues que le joueur a traitées, par clé de partie, et le jour où il l'a fait. */
export type Addressed = Readonly<Record<string, string>>;

/**
 * Une erreur d'ouverture (`mistake`, les coups de la partie, l'erreur comprise) est traitée dès que le répertoire reçoit un
 * autre coup du joueur sur une de ses positions dans la partie, à l'erreur ou avant. On compare les positions, pas l'ordre
 * des coups : le répertoire peut y arriver par un autre chemin. `fens` : la position avant chaque coup.
 */
export const addressesMistake = (mistake: readonly string[], fens: readonly string[], side: Side, added: readonly AddedMove[]): boolean =>
  mistake.some((san, ply) => ply % 2 === (side === 'w' ? 0 : 1) && added.some((move) => move.position === positionKey(fens[ply]) && move.san !== san));
