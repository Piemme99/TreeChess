import { useEffect, useMemo, useRef } from 'react';
import { gamesToDecide } from '../checks/decisions';
import { useIgnoredChecks } from '../checks/useIgnoredChecks';
import { habitAddition } from '../domain/addition';
import { useReplayedGames } from '../replay/useReplayedGames';
import { sessionSteps, settleFirst } from './steps';
import { useJudgedSteps } from './useJudgedSteps';

/** L'état du rejeu vu par le parcours : le jour, le répertoire, et les positions à trancher ce jour-là. */
export function useReplayedSession() {
  const games = useReplayedGames();
  const { source, replay, lived, recent, add } = games;
  const { ignored, ignore, unignore, clear: forgetIgnored } = useIgnoredChecks(source.games);
  const open = useMemo(() => sessionSteps(gamesToDecide(lived, ignored, replay.day)), [lived, ignored, replay.day]);
  const judged = useJudgedSteps(open);
  const { adopted, judging } = judged;
  const steps = useMemo(() => settleFirst(judged.steps, recent), [judged.steps, recent]);
  const adoptions = useMemo(
    () =>
      adopted.map((step) => ({
        step,
        key: `${step.key} ${step.games.map((checked) => checked.id).join(',')}`,
        addition: habitAddition(step.side, replay.day, step.games[0].check.position, step.played),
      })),
    [adopted, replay.day],
  );
  // Une même adoption ne s'écrit qu'une fois, même si l'effet repasse avant que le répertoire ait changé.
  const written = useRef(new Set<string>());
  useEffect(() => {
    for (const { key, addition } of adoptions) {
      if (written.current.has(key)) continue;
      written.current.add(key);
      add(addition);
    }
    // `add` change à chaque rendu ; seules de nouvelles adoptions comptent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adoptions]);

  return {
    ...games,
    steps,
    /** Tous les écarts jugés, y compris ceux que le plafond de Check laisse attendre. */
    deviations: judged.steps,
    adoptions,
    judging,
    ignored,
    ignore,
    unignore,
    forgetIgnored,
  };
}
