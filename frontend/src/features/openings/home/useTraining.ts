import { useMemo } from 'react';
import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { todayIso } from '../convert/useConvert';
import { shownLine, type Priority } from '../domain/priorities';
import { openingTrees, weakOpenings } from '../domain/weakOpenings';
import { useWorkedLines } from '../replay/useWorkedLines';
import { useReview } from '../review/useReview';
import { useReplayedSession } from '../session/useReplayedSession';
import { useV2Path } from '../workshop/routes';
import { useDiagnosis } from './useDiagnosis';
import { usePlan } from './usePlan';

/**
 * Ce que Home et la Roadmap lisent ensemble : la séance du joueur, ses points faibles, son plan. Une seule page la
 * monte à la fois : le plan n'a qu'un écrivain.
 */
export function useTraining() {
  const pathOf = useV2Path();
  const session = useReplayedSession();
  const { source, replay, known, recent, lived, reviewed } = session;
  const review = useReview(source.games, reviewed, lived, replay.today, source.start);
  const workedLines = useWorkedLines();
  const { worked } = workedLines;
  const table = useOpeningTable();
  const trees = useMemo(() => openingTrees(known, recent), [known, recent]);
  const { toWork, treated } = useMemo(() => weakOpenings(trees, worked, known), [trees, worked, known]);
  const diagnosis = useDiagnosis(toWork, recent.length);
  const today = todayIso();
  const { view: plan, history, forget: forgetPlan } = usePlan(diagnosis, review.answered, worked, today);
  const tree = pathOf('tree');
  const workOn = (priority: Priority) => `${tree}?task=weak&side=${priority.side}&line=${encodeURIComponent(shownLine(priority).join(' '))}`;
  return { pathOf, session, review, workedLines, table, toWork, treated, diagnosis, today, plan, history, forgetPlan, workOn };
}
