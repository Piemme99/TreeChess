/** La carte du répertoire sur ordinateur : grande à gauche, en miniature sous le volet, ou masquée. */
export type TreeSize = 'full' | 'mini' | 'hidden';

export const TREE_SIZES: readonly TreeSize[] = ['full', 'mini', 'hidden'];

const STORAGE = 'kumquat.v2.tree-size';

/** En miniature tant que le joueur n'a pas choisi : l'échiquier et les suggestions passent d'abord. */
export const readTreeSize = (stored: string | null): TreeSize => TREE_SIZES.find((size) => size === stored) ?? 'mini';

export const storedTreeSize = () => readTreeSize(localStorage.getItem(STORAGE));
export const storeTreeSize = (size: TreeSize) => localStorage.setItem(STORAGE, size);
