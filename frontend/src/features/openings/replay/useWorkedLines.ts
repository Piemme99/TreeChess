import { useEffect, useState } from 'react';
import type { Side } from '../domain/playedGame';
import { readStored, writeStored } from '../workshop/storage';

/** Une priorité sur laquelle le joueur a accepté un ajout : la ligne est travaillée à partir de ce jour. */
export interface WorkedLine {
  side: Side;
  path: readonly string[];
  since: string;
  /** Le dernier jour où elle a été travaillée, quand ce n'est pas le premier : le plan de la semaine le compte. */
  last?: string;
}

const same = (a: WorkedLine, b: WorkedLine) => a.side === b.side && a.path.join(' ') === b.path.join(' ');

export function useWorkedLines() {
  const [worked, setWorked] = useState<readonly WorkedLine[]>(() => JSON.parse(readStored('worked') ?? '[]') as WorkedLine[]);

  useEffect(() => writeStored('worked', JSON.stringify(worked)), [worked]);

  return {
    worked,
    // Une ligne déjà travaillée garde sa première date : l'adhérence se compte depuis le premier travail. Le jour du
    // dernier travail est noté à part.
    work: (line: WorkedLine) =>
      setWorked((current) =>
        current.some((known) => same(known, line))
          ? current.map((known) => (same(known, line) && line.since > known.since ? { ...known, last: line.since } : known))
          : [...current, line],
      ),
    // Annuler un ajout ne défait que le travail daté du même jour : un travail plus ancien garde sa date.
    unwork: (line: WorkedLine) =>
      setWorked((current) =>
        current.flatMap((known) => {
          if (!same(known, line)) return [known];
          if (known.since === line.since) return [];
          if (known.last === line.since) return [{ side: known.side, path: known.path, since: known.since }];
          return [known];
        }),
      ),
    clear: () => setWorked([]),
  };
}
