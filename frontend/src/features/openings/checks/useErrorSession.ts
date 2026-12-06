import { useEffect, useMemo, useState } from 'react';
import { useGameAnalyses } from '../analysis/gameAnalyses';
import { readStored, writeStored } from '../workshop/storage';
import { errorSteps, type Cause, type ErrorStep } from './errorSteps';

/** Les causes nommées, par clé de partie : gardées avec les autres décisions du joueur. */
function useCauses() {
  const [causes, setCauses] = useState<Readonly<Record<string, Cause>>>(() => JSON.parse(readStored('causes') ?? '{}'));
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

/** Les erreurs décisives des nouvelles parties (`keys`) qui attendent leur cause. */
export function useOpenErrors(keys: readonly string[]): ErrorStep[] {
  const { games, analyses } = useGameAnalyses();
  const [causes] = useState<Readonly<Record<string, Cause>>>(() => JSON.parse(readStored('causes') ?? '{}'));
  return useMemo(() => errorSteps(keys, games, analyses, causes), [keys, games, analyses, causes]);
}

/**
 * Après les ouvertures, le Check passe aux erreurs décisives des nouvelles parties (`keys`), une par écran. La liste
 * se fige quand cette partie commence : nommer une cause ou passer ne la fait pas bouger.
 */
export function useErrorSession(active: boolean, keys: readonly string[]) {
  const { games, analyses, waiting } = useGameAnalyses();
  const { causes, name } = useCauses();
  const open = useMemo(() => errorSteps(keys, games, analyses, causes), [keys, games, analyses, causes]);
  const [frozen, setFrozen] = useState<readonly ErrorStep[] | null>(null);
  if (active && frozen === null && open.length) setFrozen(open);
  const queue = frozen ?? [];
  const [done, setDone] = useState<ReadonlyMap<string, Cause | null>>(new Map());
  const current = queue.find((step) => !done.has(step.key));
  const mark = (key: string, cause: Cause | null) => setDone((known) => new Map(known).set(key, cause));
  // Une partie sérieuse du jour encore en cours d'analyse ici : le Check le dit plutôt que de l'oublier sans un mot.
  const analysing = keys.filter((key) => games.has(key) && !analyses.has(key)).length;
  return {
    current,
    position: current ? queue.indexOf(current) + 1 : 0,
    total: queue.length,
    named: [...done.values()].filter(Boolean).length,
    analysing: waiting ? analysing : 0,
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
