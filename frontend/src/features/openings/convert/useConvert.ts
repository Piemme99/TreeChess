import { useEffect, useState } from 'react';
import { convertAnswered } from '../domain/convert';
import type { ReviewCard, ReviewState } from '../domain/review';
import { readStored, writeStored } from '../workshop/storage';

const read = (): ReviewState => new Map(JSON.parse(readStored('convert') ?? '[]') as [string, ReviewCard][]);

/** Le jour du joueur, comme celui des nouvelles parties. */
export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Les positions gagnées à reconvertir : une carte de Leitner par partie, gardée avec les autres décisions du joueur. */
export function useConvert(today: string) {
  const [state, setState] = useState<ReviewState>(read);
  useEffect(() => writeStored('convert', JSON.stringify([...state])), [state]);
  return { state, answer: (key: string, right: boolean) => setState((current) => convertAnswered(current, key, right, today)) };
}
