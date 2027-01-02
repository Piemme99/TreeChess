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
 * Le coup recommandé, orange comme sa ligne du tableau, s'ajoute aux flèches du répertoire ou y remplace sa flèche verte ; puis
 * celui que le joueur pointe. À trois flèches, c'est le coup du répertoire le moins joué qui cède sa place, jamais celui qui
 * coûte des points.
 */
export function withExplored(arrows: readonly BoardArrow[], recommended: string | undefined, pointed: string | null): BoardArrow[] {
  let shown = [...arrows];
  const isPlanned = (arrow: BoardArrow) => 'kind' in arrow && arrow.kind === 'repertoire';
  const has = (san: string) => shown.some((arrow) => arrow.san === san && !arrow.played);
  if (recommended) {
    const own = shown.find((arrow) => arrow.san === recommended && isPlanned(arrow));
    shown = shown.filter((arrow) => arrow !== own);
    if (!has(recommended)) {
      const least = shown.filter(isPlanned).at(-1);
      if (shown.length >= MAX_ARROWS) shown = shown.filter((arrow) => arrow !== least);
      shown.push({ san: recommended, kind: 'recommended', share: own?.share ?? 0.5, emphasis: true });
    }
  }
  if (pointed && !has(pointed)) shown.push({ san: pointed, kind: 'neutral', share: 0.5, emphasis: true });
  return shown;
}

/** Les coups où poser un point d'atterrissage : ceux à jouer, pas ceux qu'on regarde. */
export const playable = (arrows: readonly BoardArrow[]): string[] =>
  arrows.flatMap((arrow) => ('kind' in arrow && (arrow.kind === 'repertoire' || arrow.kind === 'recommended') ? [arrow.san] : []));

/** Les coups rouges à jouer d'ici, jamais recommandés ; le rouge du coup adverse déjà joué n'interdit pas une reprise qui s'écrit pareil. */
export const costlyOf = (arrows: readonly BoardArrow[]): string[] => arrows.flatMap((arrow) => ('kind' in arrow && arrow.kind === 'costly' && !arrow.played ? [arrow.san] : []));
