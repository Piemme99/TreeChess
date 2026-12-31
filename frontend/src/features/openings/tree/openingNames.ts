import type { OpeningTable } from '../../../shared/utils/openings';
import type { MapNode } from './repertoireMap';

export interface OpeningName {
  /** Le nom entier : « Sicilian Defense: Smith-Morra Gambit ». */
  full: string;
  /** Ce qui s'écrit sous le coup, là où le nom change : sa partie nouvelle. Absent ailleurs, et si elle ne dit rien. */
  label?: string;
}

/**
 * Le nom de l'ouverture à chaque nœud de la carte, comme partout le dernier connu sur la ligne. Il ne s'écrit que sur
 * le coup qui le change : répété à chaque coup, il encombrerait la carte sans rien apprendre.
 */
export function openingNames(root: MapNode, table: OpeningTable): Map<string, OpeningName> {
  const names = new Map<string, OpeningName>();
  const walk = (node: MapNode, before: string | undefined) => {
    const full = table[node.position]?.name ?? before;
    // Un bout de transposition renvoie ailleurs : le nom est écrit là où la position est dessinée.
    if (full) names.set(node.key, { full, label: full === before || node.stub ? undefined : newPart(full, before) });
    for (const child of node.children) walk(child, full);
  };
  walk(root, undefined);
  return names;
}

/** « Sicilian Defense » puis « Sicilian Defense: Open » : « Open ». Revenu à un nom plus court, il n'y a rien de nouveau. */
function newPart(name: string, before: string | undefined): string | undefined {
  const parts = partsOf(name);
  const known = before ? partsOf(before) : [];
  let shared = 0;
  while (shared < parts.length && parts[shared] === known[shared]) shared += 1;
  return parts.slice(shared).filter((part) => !SAYS_NOTHING.test(part)).join(', ') || undefined;
}

/** « Normal Variation » ou « Main Line » n'apprennent rien sous un coup ; le survol les garde dans le nom entier. */
const SAYS_NOTHING = /^(Normal( (Variation|Line|System|Defense|Attack))?|Main Line|Standard (Line|Defense))$/;

const partsOf = (name: string) => name.split(/: |, /);
