import type { CSSProperties } from 'react';
import type { TreeSize } from './treeSize';

/**
 * Le Repertoire sur ordinateur : l'échiquier, et toujours à côté de lui ce que la position porte (suggestions
 * comprises). Rien ne passe sous l'échiquier et la page ne défile pas : une colonne trop longue défile seule.
 *
 * `--pane` est la hauteur sous l'en-tête, `--board` la largeur de l'échiquier, `--side` celle de la colonne, `--tree` ce
 * que la carte prend au bas de cette colonne (rien quand elle est grande : elle a la sienne, à gauche).
 */
const TREE: Record<TreeSize, string> = { full: '0px', mini: 'clamp(9.5rem, 24dvh, 15rem)', hidden: '3rem' };

/** `slim` : la barre d'une tâche, plus basse que l'en-tête et son choix de camp. */
export function paneSizes(tree: TreeSize, slim: boolean): CSSProperties {
  const pane = `calc(100dvh - ${slim ? '6rem' : '9rem'})`;
  // Carte ouverte, l'échiquier lui cède de la largeur ; sinon il prend toute la hauteur, tant que la colonne garde 20rem.
  const width = tree === 'full' ? 'calc(100vw - 62rem)' : 'calc(100vw - 25.25rem)';
  const least = tree === 'full' ? '20rem' : '22rem';
  return {
    '--pane': pane,
    '--board': `max(${least}, min(${pane}, ${width}, 56rem))`,
    '--side': tree === 'full' ? 'clamp(20rem, 24vw, 22rem)' : 'minmax(0, 1fr)',
    '--tree': TREE[tree],
  } as CSSProperties;
}

/** L'échiquier puis sa colonne, la même grille dans le volet et en construction : rien ne bouge quand on construit. */
export const SPLIT_ROW = 'lg:grid lg:grid-cols-[var(--board)_var(--side)] lg:items-start lg:gap-5';

/** La colonne : elle défile seule, au-dessus de la carte en miniature. Les marges laissent passer les ombres. */
export const SPLIT_SIDE = 'lg:-m-1.5 lg:max-h-[calc(var(--pane)-var(--tree)+0.25rem)] lg:overflow-y-auto lg:p-1.5 lg:[&>*]:shrink-0';
