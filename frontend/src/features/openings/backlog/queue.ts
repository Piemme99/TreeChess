import type { Addressed } from '../domain/addressed';
import type { LostGame } from '../domain/lostGames';
import { winChance } from '../domain/diagnosis';
import { judgeMove } from '../domain/judgement';
import type { StepVerdict } from '../session/verdict';
import type { Gap } from '../domain/gaps';
import type { Side } from '../domain/playedGame';
import { shownLine, type Priority } from '../domain/priorities';
import { positionKey, type Repertoire } from '../domain/repertoire';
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
  /** Le camp et la position où il manque un coup au joueur : deux points au même endroit n'en font qu'un. */
  place: string;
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

/** La réponse donnée à un endroit : le dernier jour qu'elle couvre, et si le joueur a choisi de n'y rien préparer. */
export interface Answer {
  day: string;
  unprepared: boolean;
}

export interface BacklogSources {
  mistakes: readonly LostGame[];
  steps: readonly SessionStep[];
  weak: readonly Priority[];
  gaps: readonly Gap[];
  stopped: readonly StoppedMove[];
  /** Les endroits où le joueur a déjà répondu, et jusqu'à quel jour (`answeredPlaces`). */
  answered: ReadonlyMap<string, Answer>;
  /** Les parties des 12 derniers mois, par camp : ce qu'un trou touchera. */
  games: Record<Side, number>;
}

// Une position sans coup préparé coûte au moins une imprécision à chaque partie qui y passe (seuil de Lichess, 5 points de chances).
const UNPREPARED = 0.05;

// Au même endroit, le point qui montre le plus reste : une partie perdue, puis des parties, un score, une statistique.
const KINDS: readonly BacklogKind[] = ['mistake', 'settle', 'weak', 'stopped', 'gap'];

const placeOf = (side: Side, position: string) => `${side} ${position}`;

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
  return { kind: 'mistake', id: `mistake ${game.key}`, side: game.side, line, shown, place: placeOf(game.side, shown), points: Math.max(0, turn.before - game.score), last: game.playedAt, lost };
};

/** Où il manque un coup au joueur : là où il s'est écarté, ou après le coup adverse imprévu. */
const missingAt = ({ kind, path, played, games }: Pick<SessionStep, 'kind' | 'path' | 'played' | 'games'>) => (kind === 'left' ? games[0].check.position : endOf([...path, played]));

const settleItem = (step: SessionStep): BacklogItem => {
  const shown = step.games[0].check.position;
  return { kind: 'settle', id: `settle ${step.key}`, side: step.side, line: step.path, shown, place: placeOf(step.side, missingAt(step)), points: step.games.length * costOf(step), last: step.games[0].game.playedAt, step };
};

const weakItem = (priority: Priority): BacklogItem => {
  const line = shownLine(priority);
  const shown = endOf(line);
  return { kind: 'weak', id: `weak ${priority.side} ${priority.path.join(' ')}`, side: priority.side, line, shown, place: placeOf(priority.side, shown), points: priority.pointsToGain, priority };
};

const stoppedItem = (move: StoppedMove): BacklogItem => ({
  kind: 'stopped', id: `stopped ${move.side} ${move.position} ${move.san}`, side: move.side, line: move.path, shown: move.position, place: placeOf(move.side, move.position), points: STOPPED_ARRIVALS * UNPREPARED, last: move.last, move,
});

const gapItem = (gap: Gap, games: number): BacklogItem => ({
  kind: 'gap', id: `gap ${gap.side} ${gap.key}`, side: gap.side, line: gap.path, shown: gap.key, place: placeOf(gap.side, gap.key), points: gap.reach * games * UNPREPARED, gap,
});

/**
 * Tout ce que le répertoire attend du joueur, le plus coûteux d'abord, un seul point par position. Celui qu'il a déjà ouvert
 * (`opened`) garde sa place face à un autre arrivé au même endroit : la carte ne change pas sous ses yeux.
 */
export function backlogOf({ mistakes, steps, weak, gaps, stopped, answered, games }: BacklogSources, opened: readonly string[] = []): BacklogItem[] {
  const items = [...mistakes.map(mistakeItem), ...steps.map(settleItem), ...weak.map(weakItem), ...stopped.map(stoppedItem), ...gaps.map((gap) => gapItem(gap, games[gap.side]))].filter(
    ({ kind, place, last }) => {
      const answer = answered.get(place);
      // Une ouverture faible demande autre chose qu'un coup à cet endroit : y avoir répondu ne la règle pas.
      if (!answer || kind === 'weak') return true;
      // Un trou là où le joueur avait un coup : il l'a retiré depuis, la question est nouvelle.
      if (kind === 'gap') return !answer.unprepared;
      return last !== undefined && last > answer.day;
    },
  );
  const isOpened = (item: BacklogItem) => Number(opened.includes(item.id));
  const places = new Map<string, BacklogItem>();
  for (const item of items) {
    const { place } = item;
    const known = places.get(place);
    if (!known) {
      places.set(place, item);
      continue;
    }
    const order = isOpened(known) - isOpened(item) || KINDS.indexOf(item.kind) - KINDS.indexOf(known.kind) || known.points - item.points;
    // Le point gardé pèse autant que le plus lourd de ceux qu'il cache, et date du plus récent : une partie nouvelle compte.
    places.set(place, { ...(order < 0 ? item : known), points: Math.max(item.points, known.points), last: [item.last ?? '', known.last ?? ''].sort()[1] || undefined });
  }
  return [...places.values()].sort((a, b) => b.points - a.points);
}

/** Les endroits passés, et le jour où ils l'ont été. */
export type Skipped = Readonly<Record<string, string>>;

/** Un point passé attend derrière tous les autres ; une nouvelle partie qui le pose encore le remet à sa place. */
export const isSkipped = ({ place, last }: BacklogItem, skipped: Skipped): boolean => place in skipped && !(last !== undefined && last > skipped[place]);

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

/**
 * Les écarts que le répertoire d'aujourd'hui peut encore trancher. Une partie se contrôle contre celui de son jour : une fois un
 * coup retiré, les parties d'avant l'opposeraient encore au joueur. Seuls restent les coups encore prévus. `reachable` : la position est toujours sur la carte.
 */
export const stillAsked = (steps: readonly SessionStep[], repertoires: Record<Side, Repertoire>, reachable: (side: Side, position: string) => boolean): SessionStep[] =>
  steps.flatMap((step) => {
    const { position } = step.games[0].check;
    const planned = step.planned.filter((san) => repertoires[step.side].moves.get(position)?.some((move) => move.san === san));
    if (!planned.length || !reachable(step.side, position)) return [];
    return [planned.length === step.planned.length ? step : { ...step, planned, verdict: step.verdict && verdictAmong(step.verdict, step.played, planned) }];
  });

/** Le verdict face aux seuls coups encore prévus ; `cp` est du point de vue du joueur, comme celui des Blancs pour les Blancs. */
function verdictAmong({ cp }: StepVerdict, played: string, planned: readonly string[]): StepVerdict {
  const best = [...planned].sort((a, b) => cp.get(b)! - cp.get(a)!)[0];
  return { cp, best, judgement: judgeMove(cp.get(best)!, cp.get(played)!, 'w') };
}

/**
 * Les endroits où le joueur a déjà dit ce qu'il joue, ou qu'il n'y prépare rien : une partie écartée (« Keep », « Not worth
 * it ») et une erreur traitée. La même question n'y revient, sous une autre forme, que si une partie plus récente la pose.
 */
export function answeredPlaces(lived: readonly CheckedGame[], ignored: ReadonlySet<string>, mistakes: readonly LostGame[], addressed: Addressed): Map<string, Answer> {
  const answered = new Map<string, Answer>();
  const answer = (place: string, day: string, unprepared = false) => {
    const known = answered.get(place);
    answered.set(place, { day: known && known.day > day ? known.day : day, unprepared: unprepared || (known?.unprepared ?? false) });
  };
  for (const step of sessionSteps(lived.filter((checked) => ignored.has(checked.key)))) answer(placeOf(step.side, missingAt(step)), step.games[0].game.playedAt, step.kind === 'uncovered');
  for (const { game, turn } of mistakes) if (game.key in addressed) answer(placeOf(game.side, endOf(game.moves.slice(0, turn.ply))), addressed[game.key]);
  return answered;
}
