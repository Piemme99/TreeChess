import { useEffect, useState } from 'react';
import { useExplorerLevel } from '../source/useExplorerLevel';
import { explore, explored, hasExplorer, useExplorerSignIn, type Database, type ExplorerResult } from '../services/explorer';

// Au-delà, on dit au joueur que l'explorateur ne répond pas plutôt que de le laisser attendre.
const TIMEOUT = 10_000;
// Les flèches du clavier traversent dix positions en une seconde : seule celle où l'on s'arrête est demandée.
const SETTLE = 150;
const NO_RATINGS: number[] = [];

export type ExplorerAnswer = ExplorerResult | 'missing' | 'failed' | 'sign-in' | undefined;

/** Ce que jouent les joueurs d'une base depuis une position ; `undefined` pendant la requête. */
export function useExplorerAt(fen: string, database: Database = 'lichess', enabled = true): ExplorerAnswer {
  const level = useExplorerLevel();
  const ratings = database === 'masters' ? NO_RATINGS : database === 'strong' ? level.strong : level.opponents;
  const key = `${database} ${ratings.join(',')} ${fen}`;
  const [found, setFound] = useState<{ key: string; result: ExplorerResult | 'failed' } | null>(null);
  const signIn = useExplorerSignIn();
  useEffect(() => {
    if (!enabled || !hasExplorer()) return;
    let live = true;
    const timer = setTimeout(() => live && setFound((known) => (known?.key === key ? known : { key, result: 'failed' })), TIMEOUT);
    const ask = setTimeout(
      () => explore(database, fen, ratings).then((result) => live && setFound({ key, result: result ?? 'failed' })),
      explored(database, fen, ratings) ? 0 : SETTLE,
    );
    return () => {
      live = false;
      clearTimeout(ask);
      clearTimeout(timer);
    };
  }, [key, database, fen, ratings, enabled]);
  if (!hasExplorer()) return 'missing';
  if (found?.key !== key) return undefined;
  return found.result === 'failed' && signIn ? 'sign-in' : found.result;
}
