import { useCallback, useEffect, useState } from 'react';
import type { Addressed } from '../domain/addressed';
import { readStored, writeStored } from '../workshop/storage';

/** Les parties traitées, gardées avec les autres décisions du joueur. */
export function useAddressed() {
  const [addressed, setAddressed] = useState<Addressed>(() => JSON.parse(readStored('addressed') ?? '{}'));
  useEffect(() => writeStored('addressed', JSON.stringify(addressed)), [addressed]);
  const mark = useCallback(
    (key: string, done: boolean) =>
      setAddressed((current) => {
        const next = { ...current };
        if (done) next[key] = new Date().toISOString().slice(0, 10);
        else delete next[key];
        return next;
      }),
    [],
  );
  return { addressed, mark };
}
