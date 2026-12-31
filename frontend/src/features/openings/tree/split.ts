/**
 * Sur un grand écran (au-delà de 90rem), le volet se partage : l'échiquier dans sa colonne, aussi haut que la carte,
 * puis une colonne de 22rem pour ce que la position porte. En dessous, le volet empile tout.
 *
 * L'échiquier suit la hauteur de la carte (`100dvh - 9rem`), sans prendre à la carte plus que la largeur ne le permet,
 * ni grossir au-delà de ce qui reste lisible à côté d'un texte de 14px, ni rapetisser sous 16rem.
 */

/**
 * Le volet empilé : l'échiquier prend sa largeur, moins ce qu'il faut sous lui pour lire et décider, jamais sous 22rem.
 * La même borne partout, sinon il change de taille d'une position à l'autre.
 */
export const STACKED_BOARD = 'lg:max-w-[max(22rem,calc(100dvh_-_26rem))]';

/** La largeur de l'échiquier, la même dans le volet et en construction : la carte ne bouge pas quand on construit. */
export const SPLIT_BOARD = 'min-[90rem]:mx-0 min-[90rem]:w-[max(16rem,min(calc(100dvh_-_9rem),calc(100vw_-_62rem),56rem))] min-[90rem]:max-w-none min-[90rem]:shrink-0';

/** En construction, l'échiquier puis le panneau, côte à côte. */
export const SPLIT_ROW = 'min-[90rem]:flex-row min-[90rem]:items-start min-[90rem]:gap-5';

/** La colonne de droite. */
export const SPLIT_SIDE = 'min-[90rem]:w-[22rem] min-[90rem]:shrink-0';
