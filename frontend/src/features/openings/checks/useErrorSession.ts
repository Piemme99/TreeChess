import { useEffect, useMemo, useState } from 'react';
import { useGameAnalyses } from '../analysis/gameAnalyses';
import { readStored, writeStored } from '../workshop/storage';
import { errorSteps, stillReading, type Cause, type ErrorStep } from './errorSteps';

export const readCauses = (): Readonly<Record<string, Cause>> => JSON.parse(readStored('causes') ?? '{}');

/** Les causes nommées, par clé de partie : gardées avec les autres décisions du joueur. */
function useCauses() {
  const [causes, setCauses] = useState(readCauses);
  useEffect(() => writeStored('causes', JSON.stringify(causes)), [causes]);
  return {
    causes,
    name: (key: string, cause: Cause | null) =>
      setCauses((current) => {
        const next = { ...current };
        if (cause) next[key] = cause;
        else delete next[key];
        return next;
      }),
  };
}

/** Les erreurs décisives des nouvelles parties (`keys`) qui attendent leur cause, et si d'autres peuvent encore venir. */
export function useOpenErrors(keys: readonly string[]): { steps: ErrorStep[]; reading: boolean } {
  const { games, analyses, loaded, analysing } = useGameAnalyses();
  const [causes] = useState(readCauses);
  const steps = useMemo(() => errorSteps(keys, games, analyses, causes), [keys, games, analyses, causes]);
  return { steps, reading: stillReading(keys, games, analyses, { loaded, analysing }) };
}

/**
 * Après les ouvertures, le Check passe aux erreurs décisives des nouvelles parties (`keys`), une par écran. La liste se
 * fige une fois les analyses du jour connues : nommer une cause, passer ou une analyse finie ensuite ne la font pas
 * bouger, et le bilan ne laisse pas place à une erreur sous les yeux du joueur.
 */
export function useErrorSession(active: boolean, keys: readonly string[]) {
  const { games, analyses, loaded, analysing } = useGameAnalyses();
  const { causes, name } = useCauses();
  const open = useMemo(() => errorSteps(keys, games, analyses, causes), [keys, games, analyses, causes]);
  const reading = stillReading(keys, games, analyses, { loaded, analysing });
  const [frozen, setFrozen] = useState<readonly ErrorStep[] | null>(null);
  if (active && frozen === null && !reading) setFrozen(open);
  const queue = frozen ?? [];
  const [done, setDone] = useState<ReadonlyMap<string, Cause | null>>(new Map());
  const current = queue.find((step) => !done.has(step.key));
  const mark = (key: string, cause: Cause | null) => setDone((known) => new Map(known).set(key, cause));
  return {
    current,
    /** Les analyses du jour ne sont pas encore toutes là : le Check attend avant son bilan. */
    reading: active && frozen === null,
    position: current ? queue.indexOf(current) + 1 : 0,
    total: queue.length,
    named: [...done.values()].filter(Boolean).length,
    onCause: (step: ErrorStep, cause: Cause) => {
      name(step.key, cause);
      mark(step.key, cause);
    },
    onUndo: (step: ErrorStep) => {
      name(step.key, null);
      setDone((known) => {
        const next = new Map(known);
        next.delete(step.key);
        return next;
      });
    },
    onSkip: (step: ErrorStep) => mark(step.key, null),
  };
}
