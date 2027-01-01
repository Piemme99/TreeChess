import { useMemo } from 'react';
import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { shownLine, type Priority } from '../domain/priorities';
import { openingTrees, weakOpenings } from '../domain/weakOpenings';
import { useWorkedLines } from '../replay/useWorkedLines';
import { useReview } from '../review/useReview';
import { useReplayedSession } from '../session/useReplayedSession';
import { useV2Path } from '../workshop/routes';

/** Ce que Home lit : la séance du joueur, sa révision, ses ouvertures faibles. */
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
  const tree = pathOf('tree');
  const workOn = (priority: Priority) => `${tree}?task=weak&side=${priority.side}&line=${encodeURIComponent(shownLine(priority).join(' '))}`;
  return { pathOf, session, review, workedLines, table, toWork, treated, workOn };
}
