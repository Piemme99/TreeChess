import { MIN_REACHED, wonPositions, type AnalysedGame } from './habits';
import type { Checkpoint, PlanItem, PlanStart } from './plan';

/** Un plan fini : son focus, ses dates, le chiffre au départ et à l'arrivée pour une habitude. */
export interface PastPlan {
  focus: string;
  since: string;
  until: string;
  baseline?: number;
  /** La part mesurée au point d'étape, quand il a pu se mesurer. */
  end?: number;
  passed: boolean;
}

/** Ce que la Roadmap montre du chemin fait : les plans finis, et les semaines tenues (leur lundi). */
export interface PlanHistory {
  done: PastPlan[];
  held: string[];
}

export const EMPTY_HISTORY: PlanHistory = { done: [], held: [] };

/** Le plan qui s'arrête aujourd'hui rejoint le chemin fait, avec son point d'étape s'il a pu se mesurer. */
export function closePlan(history: PlanHistory, plan: PlanStart, reached: Checkpoint | null, today: string): PlanHistory {
  const past: PastPlan = { focus: plan.focus, since: plan.since, until: today, passed: reached?.passed ?? false };
  if (plan.baseline !== undefined) past.baseline = plan.baseline;
  if (reached?.share != null) past.end = reached.share;
  return { ...history, done: [...history.done, past] };
}

/** Une semaine est tenue dès que tous ses engagements sont faits ; elle ne se compte qu'une fois. */
export function holdWeek(history: PlanHistory, week: string, items: readonly PlanItem[]): PlanHistory {
  if (history.held.includes(week) || !items.every((item) => item.done >= item.target)) return history;
  return { ...history, held: [...history.held, week] };
}

// Une vingtaine de parties sérieuses donnent une dizaine de positions gagnées : un point de la courbe.
export const CURVE_BLOCK = 25;

/**
 * La part des positions gagnées perdues, par tranches de 25 parties sérieuses analysées, de la plus ancienne à la plus
 * récente : la courbe qui dit si le travail paie. Une tranche sans 10 positions gagnées ne fait pas de point ; la
 * dernière, incomplète, non plus.
 */
export function wonLostCurve(games: readonly AnalysedGame[]): { until: string; share: number }[] {
  const points: { until: string; share: number }[] = [];
  for (let end = CURVE_BLOCK; end <= games.length; end += CURVE_BLOCK) {
    const block = games.slice(end - CURVE_BLOCK, end);
    const { player } = wonPositions(block);
    if (player.reached >= MIN_REACHED) points.push({ until: block[block.length - 1].game.playedAt.slice(0, 10), share: player.lost / player.reached });
  }
  return points;
}

/** Les paliers jusqu'à 2000 : chaque centaine au-dessus du classement du moment. */
export function milestones(rating: number): number[] {
  const steps: number[] = [];
  for (let step = Math.floor(rating / 100) * 100 + 100; step <= 2000; step += 100) steps.push(step);
  return steps;
}
