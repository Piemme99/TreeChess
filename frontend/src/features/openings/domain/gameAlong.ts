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
