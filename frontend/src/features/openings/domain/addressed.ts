/** Les parties perdues que le joueur a traitées, par clé de partie, et le jour où il l'a fait. */
export type Addressed = Readonly<Record<string, string>>;

/**
 * Une erreur d'ouverture est traitée dès que le répertoire reçoit une ligne qui passe par sa position (`mistake` sans son
 * dernier coup) et y joue autre chose que l'erreur.
 */
export const addressesMistake = (mistake: readonly string[], lines: readonly (readonly string[])[]): boolean => {
  const at = mistake.length - 1;
  return lines.some((line) => line.length > at && line[at] !== mistake[at] && mistake.slice(0, at).every((san, ply) => line[ply] === san));
};
