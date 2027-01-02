import type { LostGame } from '../domain/lostGames';
import { winChance } from '../domain/diagnosis';
import type { Gap } from '../domain/gaps';
import type { Side } from '../domain/playedGame';
import { shownLine, type Priority } from '../domain/priorities';
import { positionKey } from '../domain/repertoire';
import { STOPPED_ARRIVALS, type StoppedMove } from '../domain/stopped';
import type { CheckedGame } from '../checks/checkedGame';
import { replayLine } from '../position/replay';
import { sessionSteps, type SessionStep } from '../session/steps';

/** Un point du répertoire qui attend le joueur (CONTEXT.md, « Backlog »), d'où qu'il vienne. */
export type BacklogItem = {
  id: string;
  side: Side;
  /** La ligne où le point se tranche. */
  line: readonly string[];
  /** La position au bout de cette ligne. */
  shown: string;
  /** La position où il manque un coup au joueur : deux points au même endroit n'en font qu'un. */
  at: string;
  /** Ce qu'il coûte, en points sur 12 mois. */
  points: number;
  /** Le dernier jour où une partie l'a posé. */
  last?: string;
} & (
  | { kind: 'mistake'; lost: LostGame }
  | { kind: 'settle'; step: SessionStep }
  | { kind: 'weak'; priority: Priority }
  | { kind: 'gap'; gap: Gap }
  | { kind: 'stopped'; move: StoppedMove }
);

export type BacklogKind = BacklogItem['kind'];

export interface BacklogSources {
  mistakes: readonly LostGame[];
  steps: readonly SessionStep[];
  weak: readonly Priority[];
  gaps: readonly Gap[];
  stopped: readonly StoppedMove[];
  /** Les parties des 12 derniers mois, par camp : ce qu'un trou touchera. */
  games: Record<Side, number>;
}

// Une position sans coup préparé coûte au moins une imprécision à chaque partie qui y passe (seuil de Lichess, 5 points de chances).
const UNPREPARED = 0.05;

// Au même endroit, le point qui montre le plus reste : une partie perdue, puis des parties, un score, une statistique.
const KINDS: readonly BacklogKind[] = ['mistake', 'settle', 'weak', 'stopped', 'gap'];

const endOf = (line: readonly string[]) => positionKey(replayLine(line).fens[line.length]);

/** Les chances que le coup joué a coûtées face au répertoire, par partie. */
function costOf({ verdict, played }: SessionStep): number {
  if (!verdict) return UNPREPARED;
  return Math.max(UNPREPARED, winChance(verdict.cp.get(verdict.best)!) - winChance(verdict.cp.get(played)!));
}

const mistakeItem = (lost: LostGame): BacklogItem => {
  const { game, turn } = lost;
  const line = game.moves.slice(0, turn.ply);
  const shown = endOf(line);
  return { kind: 'mistake', id: `mistake ${game.key}`, side: game.side, line, shown, at: shown, points: Math.max(0, turn.before - game.score), last: game.playedAt, lost };
};

const settleItem = (step: SessionStep): BacklogItem => {
  const shown = step.games[0].check.position;
  const at = step.kind === 'left' ? shown : endOf([...step.path, step.played]);
  return { kind: 'settle', id: `settle ${step.key}`, side: step.side, line: step.path, shown, at, points: step.games.length * costOf(step), last: step.games[0].game.playedAt, step };
};

const weakItem = (priority: Priority): BacklogItem => {
  const line = shownLine(priority);
  const shown = endOf(line);
  return { kind: 'weak', id: `weak ${priority.side} ${priority.path.join(' ')}`, side: priority.side, line, shown, at: shown, points: priority.pointsToGain, priority };
};

const stoppedItem = (move: StoppedMove): BacklogItem => ({
  kind: 'stopped', id: `stopped ${move.side} ${move.position} ${move.san}`, side: move.side, line: move.path, shown: move.position, at: move.position, points: STOPPED_ARRIVALS * UNPREPARED, move,
});

const gapItem = (gap: Gap, games: number): BacklogItem => ({
  kind: 'gap', id: `gap ${gap.side} ${gap.key}`, side: gap.side, line: gap.path, shown: gap.key, at: gap.key, points: gap.reach * games * UNPREPARED, gap,
});

/** Tout ce que le répertoire attend du joueur, le plus coûteux d'abord, un seul point par position. */
export function backlogOf({ mistakes, steps, weak, gaps, stopped, games }: BacklogSources): BacklogItem[] {
  const items = [...mistakes.map(mistakeItem), ...steps.map(settleItem), ...weak.map(weakItem), ...stopped.map(stoppedItem), ...gaps.map((gap) => gapItem(gap, games[gap.side]))];
  const places = new Map<string, BacklogItem>();
  for (const item of items) {
    const place = `${item.side} ${item.at}`;
    const known = places.get(place);
    if (!known) {
      places.set(place, item);
      continue;
    }
    const order = KINDS.indexOf(item.kind) - KINDS.indexOf(known.kind) || known.points - item.points;
    // Le point gardé pèse autant que le plus lourd de ceux qu'il cache.
    places.set(place, { ...(order < 0 ? item : known), points: Math.max(item.points, known.points) });
  }
  return [...places.values()].sort((a, b) => b.points - a.points);
}

/** Les points passés, et le jour où ils l'ont été. */
export type Skipped = Readonly<Record<string, string>>;

/** Un point passé attend derrière tous les autres ; une nouvelle partie qui le pose encore le remet à sa place. */
export const isSkipped = ({ id, last }: BacklogItem, skipped: Skipped): boolean => id in skipped && !(last !== undefined && last > skipped[id]);

/**
 * Le point sous les yeux du joueur : celui déjà ouvert tant qu'il n'est pas réglé, même si un plus lourd arrive entre-temps. Un point
 * réglé puis annulé est de nouveau ouvert, et redevient le premier. `opened` : ceux ouverts pendant la visite, dans l'ordre.
 */
export function currentOf(items: readonly BacklogItem[], opened: readonly string[]): BacklogItem | undefined {
  for (const id of opened) {
    const item = items.find((candidate) => candidate.id === id);
    if (item) return item;
  }
  return items[0];
}

/**
 * Les écarts encore ouverts, quel que soit leur jour : répétés, pas écartés, et pour un oubli du joueur, pas encore corrigé sur
 * l'échiquier. Le Check, lui, n'en garde que ceux du dernier jour joué.
 */
export function openSteps(lived: readonly CheckedGame[], ignored: ReadonlySet<string>): SessionStep[] {
  const corrected = new Map<string, string>();
  for (const { game, answered } of lived) {
    for (const position of answered) {
      const place = `${game.side} ${position}`;
      if (game.playedAt > (corrected.get(place) ?? '')) corrected.set(place, game.playedAt);
    }
  }
  return sessionSteps(lived.filter((checked) => !ignored.has(checked.key))).filter(
    ({ kind, side, games }) => games.some((checked) => checked.asks) && !(kind === 'left' && (corrected.get(`${side} ${games[0].check.position}`) ?? '') > games[0].game.playedAt),
  );
}
