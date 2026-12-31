/** Les deux volets du Repertoire sur ordinateur, de part et d'autre de l'échiquier : l'arbre à gauche, les coups à droite. */
export interface Panels {
  tree: boolean;
  moves: boolean;
  /** La largeur de l'arbre tirée par le joueur, en pixels ; absente, l'arbre prend ce que l'échiquier laisse. */
  treeWidth?: number;
}

const STORAGE = 'kumquat.v2.panels';

/** Ouverts tous les deux tant que le joueur n'en a pas replié un. */
export function readPanels(stored: string | null): Panels {
  let kept: Partial<Panels> | null = null;
  try {
    kept = JSON.parse(stored ?? 'null') as Partial<Panels> | null;
  } catch {
    // Illisible : comme une première visite.
  }
  const width = kept?.treeWidth;
  return { tree: kept?.tree !== false, moves: kept?.moves !== false, ...(typeof width === 'number' && width > 0 ? { treeWidth: width } : {}) };
}

export const storedPanels = () => readPanels(localStorage.getItem(STORAGE));
export const storePanels = (panels: Panels) => localStorage.setItem(STORAGE, JSON.stringify(panels));
