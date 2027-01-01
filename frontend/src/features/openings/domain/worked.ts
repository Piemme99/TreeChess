import type { GameCheck } from './gameCheck';
import type { PlayedGame, Side } from './playedGame';
import { isProvenWeak } from './priorities';

export interface Adherence {
  followed: number;
  games: number;
}

interface WorkedOn {
  side: Side;
  path: readonly string[];
  since: string;
}

/** Une priorité sur laquelle le joueur a accepté un ajout. */
export interface WorkedLine extends WorkedOn {
  /** Le dernier jour joué au moment du premier travail : l'adhérence compte les parties d'après. */
  since: string;
  /** Le jour du dernier travail, quand il diffère : le plan de la semaine le compte. */
  last?: string;
}

const sameLine = (a: WorkedOn, b: WorkedOn) => a.side === b.side && a.path.join(' ') === b.path.join(' ');

/**
 * Les lignes travaillées, une de plus ou une retravaillée `today`. Retravaillée, elle garde son premier `since`.
 */
export function addWork(lines: readonly WorkedLine[], { side, path, since }: WorkedOn, today: string): WorkedLine[] {
  const known = lines.find((line) => sameLine(line, { side, path, since }));
  const work: WorkedLine = known ?? { side, path, since };
  const dated = today > (work.last ?? work.since) ? { ...work, last: today } : work;
  return known ? lines.map((line) => (line === known ? dated : line)) : [...lines, dated];
}

/** Annuler un travail rend la ligne comme elle était `before`, ou l'oublie si elle n'avait jamais été travaillée. */
export function undoWork(lines: readonly WorkedLine[], worked: WorkedOn, before: readonly WorkedLine[]): WorkedLine[] {
  const known = before.find((line) => sameLine(line, worked));
  return lines.flatMap((line) => (sameLine(line, worked) ? (known ? [known] : []) : [line]));
}

export const isThrough = (game: PlayedGame, path: readonly string[]) => path.every((san, index) => game.moves[index] === san);

/**
 * L'adhérence d'une ligne travaillée (CONTEXT.md) : parmi les parties passées par la ligne depuis le
 * travail, celles qui ont suivi le répertoire jusqu'au bout, ou jusqu'à ce que l'adversaire en sorte.
 */
export function adherence(checked: readonly { game: PlayedGame; check: GameCheck }[], line: WorkedOn): Adherence {
  const games = checked.filter(({ game }) => game.side === line.side && game.playedAt > line.since && isThrough(game, line.path));
  return { games: games.length, followed: games.filter(({ check }) => check.kind !== 'left').length };
}

/**
 * Une ouverture faible déjà travaillée n'est plus à faire : le score sur 12 mois mettrait des mois à le
 * dire. Elle ne revient que si les parties jouées depuis le travail la prouvent encore faible, et cède
 * d'ici là sa place parmi les `limit` à faire à la suivante. L'ordre reste celui des points à gagner,
 * le même que sur la Roadmap et dans le plan.
 */
export function splitWorked<P extends { side: Side; path: readonly string[]; average: number }>(
  priorities: readonly P[],
  worked: readonly WorkedOn[],
  games: readonly PlayedGame[],
  limit = Infinity,
): { toWork: P[]; treated: P[] } {
  const toWork: P[] = [];
  const treated: P[] = [];
  for (const priority of priorities) {
    const line = worked.find((known) => known.side === priority.side && known.path.join(' ') === priority.path.join(' '));
    if (line && !isWeakSince(line, games, priority.average)) treated.push(priority);
    else toWork.push(priority);
  }
  return { toWork: toWork.slice(0, limit), treated };
}

function isWeakSince(line: WorkedOn, games: readonly PlayedGame[], average: number): boolean {
  const since = games.filter((game) => game.side === line.side && game.playedAt > line.since && isThrough(game, line.path));
  return isProvenWeak({ games: since.length, score: since.reduce((sum, game) => sum + game.score, 0) }, average);
}

/** Un ajout travaille une ouverture faible dès qu'une de ses lignes la prolonge, quel que soit le bouton qui l'a lancé. */
export const worksOn = (weak: { side: Side; path: readonly string[] }, side: Side, lines: readonly (readonly string[])[]) =>
  weak.side === side && lines.some((line) => line.length > weak.path.length && weak.path.every((san, index) => line[index] === san));
