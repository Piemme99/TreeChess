import type { LostGame } from '../domain/lostGames';

/**
 * Où mène un point de la varicelle : l'outil de sa case, s'il existe. Une erreur d'ouverture s'ouvre dans le Repertoire, sur la
 * position où elle a été jouée, qu'il la couvre ou non ; les autres, dans la partie, là où elle a basculé.
 */
export function lostGameHref({ game, turn, reason }: LostGame, pages: { tree: string; game: string }): string {
  const key = encodeURIComponent(game.key);
  if (reason !== 'opening') return `${pages.game}?game=${key}`;
  return `${pages.tree}?side=${game.side}&line=${encodeURIComponent(game.moves.slice(0, turn.ply).join(' '))}&game=${key}`;
}
