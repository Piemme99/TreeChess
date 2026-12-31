import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { useAuthStore } from '../../../stores/authStore';
import { skipGameAnalyses, startGameAnalyses } from '../analysis/gameAnalyses';
import { useImported } from '../home/useImported';
import { mergeSaved, uploadStored } from '../workshop/storage';
import { DEMO_SOURCE, importedSource, type GameSource, type ImportedGame } from './gameSource';

export interface ImportState {
  status: 'none' | 'running' | 'done' | 'failed';
  imported: number;
  error?: string;
  finishedAt?: string;
  firstDoneAt?: string;
  /** Le compte Chess.com dont les parties s'ajoutent à celles de Lichess. */
  chesscom?: string;
}

export type SourceState =
  | { kind: 'loading' }
  /** Ni compte Lichess ni démo : l'écran de connexion. */
  | { kind: 'signed-out' }
  /** Compte Lichess, pas encore d'import réussi : l'écran d'import, ou sa progression. */
  | { kind: 'to-import'; username: string; state: ImportState }
  /** Le serveur n'a pas répondu : on ne sait pas si un import existe, on propose de relire, pas de réimporter. */
  | { kind: 'failed' }
  | { kind: 'ready'; source: GameSource };

// Les parties ne changent pas d'une page à l'autre : on ne les relit qu'une fois par compte.
let cached: { userId: string; source: GameSource } | null = null;
// Les nouvelles parties se demandent à Lichess une fois par chargement de l'application.
const refreshed = new Set<string>();

/** La source des parties des pages v2, et ce qui manque pour l'avoir. */
export function useGameSource() {
  const user = useAuthStore((store) => store.user);
  const loading = useAuthStore((store) => store.loading);
  const [demo, setDemo] = useImported();
  const [state, setState] = useState<SourceState>(() =>
    cached && user?.id === cached.userId ? { kind: 'ready', source: cached.source } : { kind: 'loading' },
  );
  const linked = Boolean(user?.lichessLinked && user.lichessUsername);

  // Une réponse arrivée après une déconnexion (ou un autre compte) ne parle plus à personne.
  const isCurrent = useCallback(() => useAuthStore.getState().user?.id === user?.id, [user]);
  const fail = useCallback(() => {
    if (isCurrent()) setState({ kind: 'failed' });
  }, [isCurrent]);

  const load = useCallback(async () => {
    if (!user || !linked) return;
    const { data } = await api.get<ImportState>('/v2/games/import');
    if (!isCurrent()) return;
    // Une synchro en cours ou ratée ne cache pas les parties d'un import déjà réussi.
    if (data.status !== 'done' && !data.firstDoneAt) {
      setState({ kind: 'to-import', username: user.lichessUsername!, state: data });
      return;
    }
    const [{ data: list }, { data: kept }] = await Promise.all([
      api.get<{ games: ImportedGame[] }>('/v2/games'),
      api.get<{ state: Record<string, unknown> }>('/v2/state'),
    ]);
    if (!isCurrent()) return;
    const source = importedSource(user.lichessUsername!, list.games, (data.firstDoneAt ?? data.finishedAt ?? new Date().toISOString()).slice(0, 10));
    const { values, upload } = mergeSaved(kept.state, (key) => localStorage.getItem(`kumquat.v2.${source.id}.${key}`));
    uploadStored(upload, values);
    source.saved = values;
    cached = { userId: user.id, source };
    setState({ kind: 'ready', source });
  }, [user, linked, isCurrent]);

  useEffect(() => {
    if (loading) return;
    if (linked) {
      if (cached?.userId === user!.id) setState({ kind: 'ready', source: cached.source });
      else load().catch(fail);
      return;
    }
    if (demo) skipGameAnalyses(DEMO_SOURCE.id);
    setState(demo ? { kind: 'ready', source: DEMO_SOURCE } : { kind: 'signed-out' });
  }, [loading, linked, user, demo, load, fail]);

  // Pendant l'import, son état se relit jusqu'à la fin.
  const running = state.kind === 'to-import' && state.state.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(
      // Une lecture ratée n'arrête pas le suivi : un état neuf relance la suivante.
      () => void load().catch(() => isCurrent() && setState((current) => ({ ...current }))),
      1500,
    );
    return () => window.clearTimeout(timer);
  }, [running, state, load, isCurrent]);

  const reload = useCallback(() => {
    if (!linked) return;
    setState({ kind: 'loading' });
    load().catch(fail);
  }, [load, linked, fail]);

  /** Avec un compte Chess.com, ses parties s'importent après celles de Lichess. */
  const startImport = useCallback(
    async (chesscom = '') => {
      if (state.kind !== 'to-import') return;
      try {
        const { data } = chesscom ? await api.put<ImportState>('/v2/games/chesscom', { username: chesscom }) : await api.post<ImportState>('/v2/games/import');
        if (isCurrent()) setState({ ...state, state: data });
      } catch (err) {
        if (isCurrent()) setState({ ...state, state: { ...state.state, status: 'failed', imported: 0, error: getApiErrorMessage(err) ?? 'The import could not start. Try again in a minute.' } });
      }
    },
    [state, isCurrent],
  );

  // Une fois les parties là, celles jouées depuis le dernier import arrivent en tâche de fond.
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(0);
  const [syncError, setSyncError] = useState<string>();
  const ready = state.kind === 'ready' && !state.source.replay;
  useEffect(() => {
    if (!ready || !user || refreshed.has(user.id)) return;
    refreshed.add(user.id);
    setSyncing(true);
    // Les analyses gardées se lisent tout de suite, pour que Home sache d'emblée quelles parties en ont une ; la synchro
    // finie relance la passe, et la partie qu'elle vient d'apporter s'analyse la première.
    if (cached) startGameAnalyses(cached.source.id, cached.source.start);
    const done = () => {
      setSyncing(false);
      if (cached) startGameAnalyses(cached.source.id, cached.source.start);
    };
    const poll = async () => {
      const { data } = await api.get<ImportState>('/v2/games/import');
      setSynced(data.imported);
      if (data.status === 'running') {
        window.setTimeout(() => void poll().catch(done), 1000);
        return;
      }
      // Même un import en partie raté a pu ajouter des parties : on les montre, avec ce qui a manqué.
      if (data.status === 'failed') setSyncError(data.error);
      if (data.imported > 0) {
        cached = null;
        await load();
      }
      done();
    };
    api
      .post<ImportState>('/v2/games/import')
      .then(poll)
      .catch(done);
  }, [ready, user, load]);

  return { state, syncing, synced, syncError, startImport, reload, tryDemo: () => setDemo(true), leaveDemo: () => setDemo(false) };
}
