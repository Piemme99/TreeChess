import type { LostGame } from '../domain/lostGames';

/** Une erreur d'ouverture, dans le Repertoire, sur la position où elle a été jouée, qu'il la couvre ou non. */
export const mistakeHref = ({ game, turn }: LostGame, tree: string): string =>
  `${tree}?side=${game.side}&line=${encodeURIComponent(game.moves.slice(0, turn.ply).join(' '))}&game=${encodeURIComponent(game.key)}`;

/** La partie, ouverte sous les cases de Home. */
export const previewHref = ({ game }: LostGame, home: string): string => `${home}?game=${encodeURIComponent(game.key)}`;
