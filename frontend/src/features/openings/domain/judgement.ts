import { winChance } from './diagnosis';
import type { Side } from './playedGame';

export type Judgement = 'inaccuracy' | 'mistake' | 'blunder';

export const JUDGEMENT_MARK: Record<Judgement, string> = { inaccuracy: '?!', mistake: '?', blunder: '??' };

// Seuils de Lichess (0,1 / 0,2 / 0,3 sur des chances comptées de −1 à 1), ramenés à nos chances de 0 à 1.
const THRESHOLDS: [Judgement, number][] = [
  ['blunder', 0.15],
  ['mistake', 0.1],
  ['inaccuracy', 0.05],
];

/** Les chances de gain, sur 0–1, que perd celui qui joue entre l'évaluation avant et après (centipions des Blancs). */
export const lostChances = (before: number, after: number, mover: Side) =>
  mover === 'w' ? winChance(before) - winChance(after) : winChance(after) - winChance(before);

/** Ce que vaut un coup pour celui qui le joue, d'après l'évaluation avant et après (centipions des Blancs). */
export function judgeMove(before: number, after: number, mover: Side): Judgement | null {
  const lost = lostChances(before, after, mover);
  return THRESHOLDS.find(([, threshold]) => lost >= threshold)?.[0] ?? null;
}

/**
 * Ce que vaut un coup face aux autres coups possibles : une position vaut son meilleur coup. L'évaluation de la position
 * elle-même, calculée à part, peut dépasser celle de tous ses coups, et même le meilleur passerait pour une faute.
 */
export function judgeAmong(after: number, others: readonly number[], mover: Side): Judgement | null {
  const best = mover === 'w' ? Math.max(after, ...others) : Math.min(after, ...others);
  return judgeMove(best, after, mover);
}
