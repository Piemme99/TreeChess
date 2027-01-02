import type { Candidate } from '../checks/useCandidates';
import { playedLine, type AddedMove } from '../domain/addition';
import { addressesMistake } from '../domain/addressed';
import { isPlayerMove } from '../domain/openingTree';
import type { PlayedGame } from '../domain/playedGame';
import type { Repertoire } from '../domain/repertoire';
import { replayLine } from '../position/replay';
import { findByPosition, startsWith, type MapNode } from '../tree/repertoireMap';
import type { BacklogItem } from './queue';

/**
 * La ligne qui se joue devant le joueur quand le point s'ouvre, jusqu'à la position où il choisit. Un point posé par une partie
 * suit l'ordre des coups du répertoire quand il mène à la même position : la partie en ajouterait un autre.
 */
export function lineTo(item: BacklogItem, map: MapNode): readonly string[] {
  if (item.kind === 'weak' || item.kind === 'gap') return item.line;
  const line = findByPosition(map, item.shown)?.path ?? item.line;
  return item.kind === 'settle' && item.step.kind === 'uncovered' ? [...line, item.step.played] : line;
}

/** Ce que l'adversaire répond tout seul : le coup le plus joué au niveau du joueur, à défaut celui de ses propres parties. */
export function likelyReply(rows: readonly Pick<Candidate, 'san' | 'share' | 'mine'>[]): string | undefined {
  const known = rows.filter((row) => row.share !== undefined);
  if (known.length) return known.reduce((top, row) => (row.share! > top.share! ? row : top)).san;
  return rows.filter((row) => row.mine > 0).sort((a, b) => b.mine - a.mine)[0]?.san;
}

export interface Choice {
  /** La ligne préparée, jusqu'au dernier coup du joueur : la réponse jouée toute seule après lui n'en est pas. */
  line: readonly string[];
  /** Ses coups que le répertoire n'a pas encore. */
  moves: AddedMove[];
  /** Le coup du joueur sur la position du point, et son rang dans la ligne. */
  own?: { san: string; ply: number };
  /** Le point est tranché ; sinon « Next » le remet derrière les autres. */
  settles: boolean;
}

const NOTHING: Choice = { line: [], moves: [], settles: false };

/** Ce que « Next » garde de ce qui est sur l'échiquier. `target` : la ligne du point (`lineTo`). */
export function choiceOn(item: BacklogItem, target: readonly string[], path: readonly string[], repertoire: Repertoire, games: readonly Pick<PlayedGame, 'moves'>[]): Choice {
  const { side } = item;
  let end = path.length;
  while (end > 0 && !isPlayerMove(side, end)) end--;
  const line = path.slice(0, end);
  // Reculer dans la ligne du point, ou ne rien y jouer, ne prépare rien.
  if (startsWith(target, line)) return NOTHING;
  const played = playedLine(repertoire, line, games);
  const moves = played.complete ? played.moves : [];
  const at = isPlayerMove(side, target.length + 1) ? target.length : target.length + 1;
  const own = startsWith(line, target) ? line[at] : undefined;
  return { line, moves, own: own === undefined ? undefined : { san: own, ply: at }, settles: settles(item, own, moves) };
}

function settles(item: BacklogItem, own: string | undefined, moves: readonly AddedMove[]): boolean {
  if (item.kind === 'mistake') {
    const { game, turn } = item.lost;
    // Rejouer l'erreur ne la corrige pas ; préparer un autre coup plus tôt dans la partie, si.
    const played = game.moves.slice(0, turn.ply + 1);
    return (own !== undefined && own !== game.moves[turn.ply]) || addressesMistake(played, replayLine(played).fens, game.side, moves);
  }
  if (own === undefined) return false;
  if (item.kind === 'weak') return moves.length > 0;
  return item.kind !== 'stopped' || own === item.move.san;
}

/** Les parties déjà jouées qui ont répondu autrement là où le joueur vient de choisir : elles ne reposent pas la question. */
export function answeredOtherwise<G extends { key: string; game: Pick<PlayedGame, 'side' | 'moves'> }>(item: BacklogItem, { line, own }: Choice, lived: readonly G[]): string[] {
  if (!own) return [];
  const before = line.slice(0, own.ply);
  const through = lived.filter(({ game }) => game.side === item.side && game.moves.length > own.ply && startsWith(game.moves, before) && game.moves[own.ply] !== own.san);
  // Celles du point ont pu arriver par un autre ordre de coups : leur coup se lit là où chacune a quitté le répertoire.
  const raised = item.kind === 'settle' ? item.step.games.filter(({ game, check }) => game.moves[item.step.kind === 'left' ? check.ply : check.ply + 1] !== own.san) : [];
  return [...new Set([...through, ...raised].map(({ key }) => key))];
}
