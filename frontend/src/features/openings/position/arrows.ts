import type { BoardArrow } from '../board/ArrowBoard';

export const MAX_ARROWS = 3;

export interface ArrowCandidate {
  san: string;
  /** Parties passées par le coup sur la période récente. */
  games: number;
}

/**
 * Trois flèches au plus sur un échiquier de position : le coup qui a fait quitter le répertoire
 * (gris, s'il y en a un), puis les coups du répertoire les plus joués sur 12 mois (vert), épais
 * selon leur part. Les autres coups du répertoire restent lisibles ailleurs (arbre, ligne « Repertoire »).
 */
export function relevantArrows(planned: readonly ArrowCandidate[], total: number, deviation?: string): BoardArrow[] {
  const arrows: BoardArrow[] = [];
  if (deviation) arrows.push({ san: deviation, kind: 'neutral', share: 0.5, emphasis: true });
  const byGames = [...planned].sort((a, b) => b.games - a.games);
  for (const move of byGames.slice(0, MAX_ARROWS - arrows.length)) {
    arrows.push({ san: move.san, kind: 'repertoire', share: total ? Math.max(0.2, move.games / total) : 0.5 });
  }
  return arrows;
}

/**
 * En se promenant, le coup du moteur s'ajoute aux flèches du répertoire, puis celui que le joueur pointe dans le tableau.
 * À trois flèches, c'est le coup du répertoire le moins joué qui cède sa place, jamais celui qui coûte des points.
 */
export function withExplored(arrows: readonly BoardArrow[], engine: string | null, pointed: string | null): BoardArrow[] {
  let shown = [...arrows];
  const has = (san: string) => shown.some((arrow) => arrow.san === san && !arrow.played);
  if (engine && !has(engine)) {
    const least = shown.filter((arrow) => 'kind' in arrow && arrow.kind === 'repertoire').at(-1);
    if (shown.length >= MAX_ARROWS) shown = shown.filter((arrow) => arrow !== least);
    shown.push({ san: engine, kind: 'engine', share: 0.5, emphasis: true });
  }
  if (pointed && !has(pointed)) shown.push({ san: pointed, kind: 'neutral', share: 0.5, emphasis: true });
  return shown;
}
