import type { CSSProperties } from 'react';
import type { Panels } from './panels';

/**
 * Le Repertoire sur ordinateur : l'échiquier au milieu, toujours là ; l'arbre dans un volet à gauche, les coups et ce que
 * la position porte dans un volet à droite. Replié, un volet n'est plus qu'une languette. Rien ne passe sous l'échiquier et
 * la page ne défile pas : un volet trop long défile seul.
 *
 * `--pane` est la hauteur sous l'en-tête, `--tree` et `--moves` les largeurs des volets, `--board` celle de l'échiquier.
 */
const ROOM = '(min(100vw, 160rem) - 6.5rem)';
const FOLDED = '2.5rem';
const MOVES = 'clamp(21rem, 23vw, 30rem)';
export const TREE_MIN = 208;

/** `slim` : la barre d'une tâche, plus basse que l'en-tête et son choix de camp. */
export function paneSizes({ tree, moves, treeWidth }: Panels, slim: boolean): CSSProperties {
  const pane = `calc(100dvh - ${slim ? '6rem' : '9rem'})`;
  // Sans largeur choisie, l'arbre prend ce que laisse un échiquier de toute la hauteur ; replier les coups ne l'élargit pas.
  const open = treeWidth
    ? `clamp(${TREE_MIN}px, ${treeWidth}px, calc(${ROOM} - ${MOVES} - 20rem))`
    : `clamp(${TREE_MIN}px, calc(${ROOM} - ${MOVES} - ${pane}), 48rem)`;
  return {
    '--pane': pane,
    '--tree': tree ? open : FOLDED,
    '--moves': moves ? MOVES : FOLDED,
    '--board': `max(20rem, min(${pane}, calc(${ROOM} - var(--tree) - var(--moves)), 56rem))`,
  } as CSSProperties;
}

/** L'échiquier et le volet de droite, la même grille quand on construit : rien ne bouge. */
export const SPLIT_ROW = 'lg:grid lg:grid-cols-[minmax(0,1fr)_var(--moves)] lg:items-start lg:gap-5';

/** L'échiquier, au milieu de la place que laissent les volets. */
export const SPLIT_BOARD = 'lg:mx-auto lg:w-[var(--board)]';

/** Le contenu du volet de droite défile seul. Les marges laissent passer les ombres. */
export const SPLIT_SIDE = 'lg:-m-1.5 lg:max-h-[calc(var(--pane)+0.25rem)] lg:overflow-y-auto lg:p-1.5 lg:[&>*]:shrink-0';
