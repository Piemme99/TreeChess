import type { DraftMove } from './addition';

/** Un coup de la partie d'où part une construction, vu depuis l'échiquier du constructeur. */
export interface GameMove {
  san: string;
  /** Son rang dans la partie, à partir de 1 : celui que `figurineMove` attend. */
  ply: number;
  /** L'échiquier est passé par ce coup : la ligne construite suit encore la partie jusque-là. */
  followed: boolean;
  /** Le coup que la partie a joué dans la position de l'échiquier. */
  next: boolean;
}

/**
 * La partie d'où part une construction, depuis le coup `from` : on garde sous les yeux ce qui s'y est joué pendant
 * qu'on prépare. L'échiquier la suit tant qu'il rejoue ses coups ; au premier autre coup, il l'a quittée.
 */
export function gameAlong(game: readonly string[], from: number, path: readonly string[]): GameMove[] {
  let common = 0;
  while (common < path.length && common < game.length && path[common] === game[common]) common++;
  const onGame = common === path.length;
  return game.slice(from).map((san, index) => {
    const at = from + index;
    return { san, ply: at + 1, followed: at < common, next: onGame && at === path.length };
  });
}

/**
 * Un coup de la partie, cliqué, la rejoue jusqu'à lui : les coups qui manquent au brouillon y entrent, ceux qu'il a
 * déjà n'y sont pas répétés. Rien avant `start`, la position d'où l'on construit : ces coups-là sont au répertoire.
 */
export function draftAlongGame(draft: readonly DraftMove[], game: readonly string[], start: number, ply: number): DraftMove[] {
  const known = new Set(draft.map((move) => move.path.join(' ')));
  const added: DraftMove[] = [];
  for (let length = start + 1; length <= ply; length++) {
    const path = game.slice(0, length);
    if (!known.has(path.join(' '))) added.push({ path, source: 'habit' });
  }
  return [...draft, ...added];
}
