import { Chess } from 'chess.js';
import { isPlayerMove } from './openingTree';
import type { PlayedGame } from './playedGame';
import type { MoveSource } from './preparation';
import { positionKey, type Repertoire, type RepertoireMove } from './repertoire';

export interface AddedMove {
  position: string;
  san: string;
  source: MoveSource;
}

/** Un ajout accepté par le joueur, daté du jour où il l'a accepté. */
export interface Addition {
  side: Repertoire['side'];
  addedAt: string;
  moves: AddedMove[];
}

/** L'ajout d'un coup que le joueur a joué dans ses parties, tel quel, à la position qu'il a quittée. */
export const habitAddition = (side: Addition['side'], addedAt: string, position: string, san: string): Addition => ({
  side,
  addedAt,
  moves: [{ position, san, source: 'habit' }],
});

/** Un coup joué par le joueur pendant qu'il construit son ajout : `path` part du début et finit par lui. */
export interface DraftMove {
  path: readonly string[];
  source: MoveSource;
}

export function draftMoves(draft: readonly DraftMove[]): AddedMove[] {
  return draft.map(({ path, source }) => {
    const chess = new Chess();
    for (const san of path.slice(0, -1)) chess.move(san);
    return { position: positionKey(chess.fen()), san: path[path.length - 1], source };
  });
}

/**
 * La ligne jouée sur l'échiquier du Repertoire, prête à s'ajouter en un clic : ses coups que le répertoire n'a pas encore.
 * `complete` : le joueur y a répondu, même par un coup déjà au répertoire (transposition) ; un coup adverse seul ne fait pas
 * un ajout.
 */
export function playedLine(repertoire: Repertoire, path: readonly string[], games: readonly Pick<PlayedGame, 'moves'>[]): { moves: AddedMove[]; complete: boolean } {
  const line = path.map((_, index): DraftMove => {
    const upTo = path.slice(0, index + 1);
    return { path: upTo, source: games.some((game) => upTo.every((san, ply) => game.moves[ply] === san)) ? 'habit' : 'level' };
  });
  const moves = draftMoves(line);
  const isNew = ({ position, san }: AddedMove) => !repertoire.moves.get(position)?.some((known) => known.san === san);
  const first = moves.findIndex(isNew);
  return { moves: moves.filter(isNew), complete: first >= 0 && moves.some((_, index) => index >= first && isPlayerMove(repertoire.side, index + 1)) };
}

/** Les lignes du brouillon, chacune jusqu'à son dernier coup : celles qu'aucune autre ne prolonge. */
export function draftLines(draft: readonly DraftMove[]): (readonly string[])[] {
  const keys = draft.map(({ path }) => path.join(' '));
  return draft.filter((_, index) => !keys.some((key) => key.startsWith(`${keys[index]} `))).map(({ path }) => path);
}

/**
 * Le brouillon au départ d'une construction : les coups donnés, qu'« Undo » ne reprend pas, puis le coup gardé de la
 * partie, qu'il reprend comme un geste.
 */
export function draftStart(given: readonly (readonly string[])[], kept: readonly string[] | undefined): { draft: DraftMove[]; steps: number[] } {
  const draft = given.map((path): DraftMove => ({ path, source: 'habit' }));
  if (!kept) return { draft, steps: [] };
  return { draft: [...draft, { path: kept, source: 'habit' }], steps: [draft.length] };
}

/**
 * « Undo » reprend le dernier geste entier : un coup joué sur l'échiquier, ou tous ceux qu'un clic sur la partie a
 * ajoutés. `steps` garde, pour chaque geste, la longueur du brouillon juste avant lui ; ce qui précède le premier
 * (les coups donnés) ne se reprend pas. L'échiquier revient où était le premier coup repris, jamais avant `start`.
 */
export function takeBack(
  draft: readonly DraftMove[],
  steps: readonly number[],
  start: readonly string[],
): { draft: readonly DraftMove[]; steps: readonly number[]; path: readonly string[] } | undefined {
  const before = steps.at(-1);
  if (before === undefined) return undefined;
  const first = draft[before].path.slice(0, -1);
  return { draft: draft.slice(0, before), steps: steps.slice(0, -1), path: first.length >= start.length ? first : start };
}

export function withAdditions(repertoire: Repertoire, additions: readonly Addition[]): Repertoire {
  const moves = new Map<string, readonly RepertoireMove[]>(repertoire.moves);
  for (const addition of additions) {
    if (addition.side !== repertoire.side) continue;
    for (const { position, san, source } of addition.moves) {
      const known = moves.get(position) ?? [];
      if (!known.some((move) => move.san === san)) moves.set(position, [...known, { san, source, addedAt: addition.addedAt }]);
    }
  }
  return { side: repertoire.side, moves };
}
