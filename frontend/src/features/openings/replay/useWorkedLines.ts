import { useEffect, useState } from 'react';
import { addWork, undoWork, type WorkedLine } from '../domain/worked';
import { readStored, writeStored } from '../workshop/storage';

export type { WorkedLine };

export function useWorkedLines() {
  const [worked, setWorked] = useState<readonly WorkedLine[]>(() => JSON.parse(readStored('worked') ?? '[]') as WorkedLine[]);

  useEffect(() => writeStored('worked', JSON.stringify(worked)), [worked]);

  return {
    worked,
    /** Note le travail fait `today`, et rend de quoi l'annuler. */
    work: (line: Omit<WorkedLine, 'last'>, today: string) => {
      setWorked((current) => addWork(current, line, today));
      return () => setWorked((current) => undoWork(current, line, worked));
    },
    clear: () => setWorked([]),
  };
}
