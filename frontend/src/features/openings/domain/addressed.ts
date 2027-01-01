/** Les parties perdues que le joueur a traitées, par clé de partie, et le jour où il l'a fait. */
export type Addressed = Readonly<Record<string, string>>;

/**
 * Une erreur d'ouverture (`mistake`, les coups de la partie, l'erreur comprise) est traitée dès que le répertoire reçoit une
 * ligne où le joueur joue autre chose que dans la partie, à l'erreur ou avant : il n'y arrivera plus par ce chemin.
 */
export const addressesMistake = (mistake: readonly string[], lines: readonly (readonly string[])[]): boolean => {
  const at = mistake.length - 1;
  return lines.some((line) => {
    const left = mistake.findIndex((san, ply) => line[ply] !== san);
    return left !== -1 && left < line.length && (at - left) % 2 === 0;
  });
};
