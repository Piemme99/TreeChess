import { useEffect, useMemo, useState } from 'react';
import { readCauses } from '../checks/useErrorSession';
import { useConvert } from '../convert/useConvert';
import type { AnalysedGame, WeakPoint } from '../domain/habits';
import { checkpoint, currentPlan, weekCounts, weekItems, weekStart, type PlanStart } from '../domain/plan';
import type { Side } from '../domain/playedGame';
import type { ReviewState } from '../domain/review';
import type { WorkedLine } from '../replay/useWorkedLines';
import { readStored, writeStored } from '../workshop/storage';
import { useAnalysedGames } from './useDiagnosis';

const read = (): PlanStart | null => JSON.parse(readStored('plan') ?? 'null') as PlanStart | null;

/**
 * Le plan du joueur (README, « Screen 2 — Home ») : gardé avec ses décisions, repris au point faible n°1 quand son point
 * d'étape est franchi ; la semaine se compte sur ce que Kumquat a vu depuis lundi.
 */
export function usePlan({ weakPoints, loaded, slips }: { weakPoints: readonly WeakPoint[]; loaded: boolean; slips: readonly unknown[] }, review: Record<Side, ReviewState>, worked: readonly WorkedLine[], today: string) {
  const { window, analysed } = useAnalysedGames();
  const { state: convert } = useConvert(today);
  const [causes] = useState(readCauses);
  const [stored, setStored] = useState(read);

  const played = useMemo(() => {
    const positions = new Map(analysed.map((game) => [game.game.key, game.positions]));
    return window.map((game) => ({ game, positions: positions.get(game.key) }));
  }, [window, analysed]);
  const since = (day: string): AnalysedGame[] => analysed.filter(({ game }) => game.playedAt.slice(0, 10) >= day);
  const reached = stored?.baseline !== undefined ? checkpoint(stored.baseline, since(stored.since)) : null;
  // Tant que les analyses ne sont pas lues, l'habitude n'est pas encore un point faible : le plan gardé tient.
  const plan = loaded ? currentPlan(stored, weakPoints, reached, today) : stored;
  const changed = JSON.stringify(plan) !== JSON.stringify(stored);
  useEffect(() => {
    if (!loaded || !plan || !changed) return;
    setStored(plan);
    writeStored('plan', JSON.stringify(plan));
  }, [loaded, plan, changed]);

  const week = weekStart(today);
  if (!plan) return null;
  const counts = weekCounts(plan.focus, week, { games: played, causes, convert, review: [review.w, review.b], worked });
  return {
    plan,
    week,
    convert,
    items: weekItems(plan.focus, counts, slips.length),
    checkpoint: plan.baseline !== undefined ? checkpoint(plan.baseline, since(plan.since)) : null,
  };
}

export type Plan = NonNullable<ReturnType<typeof usePlan>>;
