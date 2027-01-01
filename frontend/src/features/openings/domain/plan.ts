import { LEVEL_2000, MIN_REACHED, wonPositions, type AnalysedGame, type WeakPoint } from './habits';
import { PER_DAY } from './convert';
import type { Evaluation } from './diagnosis';
import { decisiveError, type FullGame } from './fullGame';
import type { Side } from './playedGame';
import type { ReviewState } from './review';

/**
 * Le plan d'entraînement (CONTEXT.md, Weekly plan) : un focus, le point faible n°1 quand le plan commence, tenu jusqu'à
 * son point d'étape ; chaque semaine, des engagements que Kumquat compte lui-même.
 */
export interface PlanStart {
  /** `won-lost`, ou `opening:<side>:<coups>` pour une ouverture faible. */
  focus: string;
  /** Le jour où le plan a commencé : le point d'étape se mesure sur les parties jouées depuis. */
  since: string;
  /** La part des positions gagnées perdues au départ, pour une habitude. */
  baseline?: number;
}

// La semaine de PMG (docs/road-to-2000-pmg.md, « The week ») : 3 parties sérieuses, chacune relue.
export const WEEK_GAMES = 3;
// Trois jours de séance de conversion.
export const WEEK_CONVERT = 3 * PER_DAY;
// Le point d'étape : assez de parties pour revoir une dizaine de positions gagnées.
export const CHECKPOINT_GAMES = 15;
// Un point d'étape demande 5 points de mieux, sans viser plus bas que le niveau 2000.
const STEP = 0.05;

export const focusOf = (weakPoint: WeakPoint): string =>
  weakPoint.kind === 'habit' ? weakPoint.habit.kind : `opening:${weakPoint.priority.side}:${weakPoint.priority.path.join(' ')}`;

/** Le lundi de la semaine d'un jour (AAAA-MM-JJ, UTC) : le plan repart chaque lundi, une semaine manquée ne casse rien. */
export function weekStart(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** Ce que Kumquat a vu cette semaine. */
export interface WeekCounts {
  /** Parties sérieuses jouées depuis lundi. */
  games: number;
  /** Parmi elles, celles passées au Check (cause nommée, ou rien à y voir). */
  checked: number;
  /** Positions de conversion répondues depuis lundi. */
  converted: number;
  /** Une séance de révision menée au bout depuis lundi. */
  reviewed: boolean;
  /** La ligne du focus travaillée depuis lundi, pour une ouverture. */
  worked: boolean;
}

export type PlanItem = { kind: 'games' | 'checks' | 'convert' | 'review' | 'opening'; done: number; target: number };

/**
 * Les engagements de la semaine : des parties, chacune relue, le travail du focus, une révision du répertoire. Une
 * position convertie revient au mieux une fois dans la semaine : on n'en demande pas plus que de positions lâchées
 * (`slips`).
 */
export function weekItems(focus: string, counts: WeekCounts, slips: number): PlanItem[] {
  const work: PlanItem =
    focus === 'won-lost'
      ? { kind: 'convert', done: counts.converted, target: Math.max(1, Math.min(WEEK_CONVERT, slips)) }
      : { kind: 'opening', done: counts.worked ? 1 : 0, target: 1 };
  const items: PlanItem[] = [
    { kind: 'games', done: counts.games, target: WEEK_GAMES },
    // Chaque partie jouée se relit, au moins les trois demandées.
    { kind: 'checks', done: counts.checked, target: Math.max(WEEK_GAMES, counts.games) },
    work,
    { kind: 'review', done: counts.reviewed ? 1 : 0, target: 1 },
  ];
  return items.map((item) => ({ ...item, done: Math.min(item.done, item.target) }));
}

export interface Checkpoint {
  /** Parties sérieuses analysées depuis le début du plan, sur `CHECKPOINT_GAMES`. */
  games: number;
  target: number;
  /** La part mesurée sur ces parties, quand elles sont assez nombreuses et ont assez de positions gagnées. */
  share: number | null;
  passed: boolean;
}

/** L'objectif d'un point d'étape : 5 points de mieux que le départ, jamais plus bas que le niveau 2000. */
export const checkpointTarget = (baseline: number) => Math.max(LEVEL_2000.wonLost, baseline - STEP);

/**
 * Le point d'étape d'une habitude : après 15 parties sérieuses analysées depuis le début du plan, et au moins 10
 * positions gagnées dedans, la part perdue face à l'objectif. `since` : les parties jouées depuis le début du plan.
 */
export function checkpoint(baseline: number, since: readonly AnalysedGame[]): Checkpoint {
  const target = checkpointTarget(baseline);
  const { player } = wonPositions(since);
  const share = since.length >= CHECKPOINT_GAMES && player.reached >= MIN_REACHED ? player.lost / player.reached : null;
  return { games: Math.min(since.length, CHECKPOINT_GAMES), target, share, passed: share !== null && share <= target };
}

/**
 * Le plan en cours, ou celui qui commence aujourd'hui. Une habitude tient jusqu'à son point d'étape franchi, même si
 * elle passe un moment sous le seuil d'un point faible. Une ouverture tient tant qu'elle est faible, et au moins la
 * semaine où elle a commencé et celle où sa ligne est travaillée : elle quitte alors les points faibles, et le plan passe
 * au suivant le lundi. Alors
 * le point faible n°1 du moment devient le focus. Son départ : le chiffre du point d'étape franchi s'il garde le même
 * focus (les 200 parties retardent sur les dernières), sinon son chiffre du moment.
 */
export function currentPlan(stored: PlanStart | null, weakPoints: readonly WeakPoint[], reached: Checkpoint | null, today: string, worked: WeekSources['worked'] = []): PlanStart | null {
  const [first] = weakPoints;
  const stillWeak = stored !== null && weakPoints.some((weakPoint) => focusOf(weakPoint) === stored.focus);
  if (stored && !reached?.passed && (stored.focus === 'won-lost' || stillWeak || stored.since >= weekStart(today) || workedSince(stored.focus, weekStart(today), worked))) return stored;
  if (!first) return null;
  const focus = focusOf(first);
  if (first.kind !== 'habit') return { focus, since: today };
  const baseline = reached?.passed && reached.share !== null && stored?.focus === focus ? reached.share : first.habit.player;
  return { focus, since: today, baseline };
}

/** La ligne d'une ouverture, focus du plan, travaillée depuis le jour `week`. */
function workedSince(focus: string, week: string, worked: WeekSources['worked']): boolean {
  const [, side, path] = focus.split(':');
  return worked.some((line) => line.side === side && line.path.join(' ') === path && (line.last ?? line.since) >= week);
}

/** Ce qu'il faut pour compter la semaine, lu dans les décisions du joueur. */
export interface WeekSources {
  /** Les parties sérieuses, avec leur analyse quand elle est faite. */
  games: readonly { game: FullGame; positions?: readonly Evaluation[] }[];
  causes: Readonly<Record<string, unknown>>;
  convert: ReviewState;
  /** Le jour de la dernière séance de révision menée au bout. */
  reviewFinished?: string;
  /** `last` : le jour du dernier travail, quand ce n'est pas `since`, le dernier jour joué avant le premier. */
  worked: readonly { side: Side; path: readonly string[]; since: string; last?: string }[];
}

/**
 * La semaine depuis lundi (`week`) : une partie est relue quand sa cause est nommée, ou quand son analyse ne lui trouve
 * pas d'erreur décisive ; la révision compte une fois une séance menée au bout ; l'ouverture du focus, dès sa ligne travaillée.
 */
export function weekCounts(focus: string, week: string, sources: WeekSources): WeekCounts {
  const played = sources.games.filter(({ game }) => game.playedAt.slice(0, 10) >= week);
  const checked = played.filter(({ game, positions }) => game.key in sources.causes || (positions !== undefined && !decisiveError(game, positions))).length;
  const since = (card: { reviewedAt: string }) => card.reviewedAt >= week;
  return {
    games: played.length,
    checked,
    converted: [...sources.convert.values()].filter(since).length,
    reviewed: sources.reviewFinished !== undefined && sources.reviewFinished >= week,
    worked: workedSince(focus, week, sources.worked),
  };
}

export type TodayTask = 'convert' | 'opening' | 'review' | 'done';

/**
 * Le travail du jour, un seul bouton : le focus d'abord (les positions du jour à convertir, ou la ligne de l'ouverture),
 * puis la révision s'il en reste à faire cette semaine. Le Check n'y est pas : il a son bandeau.
 */
export function todayTask(items: readonly PlanItem[], convertLeftToday: number, reviewDue: number): TodayTask {
  const left = (kind: PlanItem['kind']) => items.some((item) => item.kind === kind && item.done < item.target);
  if (left('convert') && convertLeftToday > 0) return 'convert';
  if (left('opening')) return 'opening';
  if (left('review') && reviewDue > 0) return 'review';
  return 'done';
}
