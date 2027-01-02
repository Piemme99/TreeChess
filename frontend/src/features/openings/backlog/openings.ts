import { resolveOpening, type OpeningTable } from '../../../shared/utils/openings';
import type { Side } from '../domain/playedGame';
import { replayLine } from '../position/replay';
import type { BacklogItem } from './queue';

/** Une ouverture du Backlog, dans un camp, et ce qu'il y reste. */
export interface BacklogOpening {
  key: string;
  side: Side;
  name: string;
  left: number;
}

// Un point garde son ouverture : un trou peut se trouver un ordre de coups plus joué pendant la recherche, et changerait de nom sous
// les yeux du joueur.
const names = new Map<string, string>();

/** La famille d'une ligne, sans sa variante : « Sicilian Defense: Open » et « Sicilian Defense: Alapin » se travaillent ensemble. */
function familyOf(line: readonly string[], table: OpeningTable): string {
  if (!line.length) return 'First move';
  return resolveOpening(replayLine(line).fens, table)?.name.split(/: |, /)[0] ?? 'Other';
}

/** Le même nom dans les deux camps fait deux ouvertures : on n'y prépare pas les mêmes coups. */
export function openingOf(item: BacklogItem, table: OpeningTable): Omit<BacklogOpening, 'left'> {
  const line = item.kind === 'settle' && item.step.kind === 'uncovered' ? [...item.line, item.step.played] : item.line;
  const name = names.get(item.id) ?? familyOf(line, table);
  names.set(item.id, name);
  return { key: `${item.side} ${name}`, side: item.side, name };
}

/** Ce qu'il reste par ouverture, celle qui coûte le plus en tout d'abord. */
export function openingsOf(items: readonly BacklogItem[], table: OpeningTable): BacklogOpening[] {
  const openings = new Map<string, BacklogOpening & { points: number }>();
  for (const item of items) {
    const opening = openingOf(item, table);
    const known = openings.get(opening.key) ?? { ...opening, left: 0, points: 0 };
    openings.set(opening.key, { ...known, left: known.left + 1, points: known.points + item.points });
  }
  return [...openings.values()].sort((a, b) => b.points - a.points).map(({ key, side, name, left }) => ({ key, side, name, left }));
}

/**
 * Les points à donner : tous, ou ceux de l'ouverture choisie, dans le même ordre. Une fois elle finie, ceux de la plus coûteuse
 * qui reste : on enchaîne sans avoir à choisir.
 */
export function pointsOf(items: readonly BacklogItem[], chosen: string | null, table: OpeningTable | null): readonly BacklogItem[] {
  if (!chosen || !table) return items;
  const openings = openingsOf(items, table);
  const key = openings.some((opening) => opening.key === chosen) ? chosen : openings[0]?.key;
  return items.filter((item) => openingOf(item, table).key === key);
}
