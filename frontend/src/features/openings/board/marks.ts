/** Ce que le joueur dessine au clic droit : une flèche, ou une case entourée quand départ et arrivée se confondent. */
export interface Mark {
  from: string;
  to: string;
}

/** Dessiner une deuxième fois la même marque l'efface. */
export function toggleMark(marks: readonly Mark[], mark: Mark): Mark[] {
  const others = marks.filter(({ from, to }) => from !== mark.from || to !== mark.to);
  return others.length < marks.length ? others : [...marks, mark];
}

/** La case sous un point donné en fractions du plateau (0 à 1, depuis le coin en haut à gauche) ; rien en dehors. */
export function squareAt(x: number, y: number, flipped: boolean): string | null {
  const column = Math.floor(x * 8);
  const row = Math.floor(y * 8);
  if (column < 0 || column > 7 || row < 0 || row > 7) return null;
  return `${'abcdefgh'[flipped ? 7 - column : column]}${flipped ? row + 1 : 8 - row}`;
}
