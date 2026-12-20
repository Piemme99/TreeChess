import { Chess } from 'chess.js';
import { useSyncExternalStore } from 'react';
import { api } from '../../../services/api';
import type { Evaluation } from '../domain/diagnosis';
import { isSerious, type FullGame } from '../domain/fullGame';
import { terminal } from '../services/engine';
import { analysePositions, analyserStarted } from './analyser';
import { ANALYSIS_ENGINE } from './engineSetting';
import { analysisWindow, toAnalyse, usableAnalyses, type StoredAnalysis } from './toAnalyse';

/** Une partie entière telle que l'envoie GET /api/v2/games/full. */
interface ApiFullGame {
  source: string;
  id: string;
  color: 'white' | 'black';
  moves: string;
  clocks: number[] | null;
  initial: number | null;
  increment: number | null;
  score: number;
  playedAt: string;
}

export interface GameAnalyses {
  /** Les 200 dernières parties sérieuses et toutes celles depuis la naissance du répertoire, par clé. */
  games: ReadonlyMap<string, FullGame>;
  /** Les parties sérieuses des 12 derniers mois, toutes, au-delà des 200 analysées. */
  seriousYear: number;
  /** Leurs analyses connues, une position avant chaque coup plus la dernière. */
  analyses: ReadonlyMap<string, Evaluation[]>;
  /** Parties encore à analyser sur cet appareil. */
  waiting: number;
  /** Les parties et leurs analyses gardées sont lues. */
  loaded: boolean;
  /** Le moteur de cet appareil analyse en ce moment : faux s'il ne démarre pas. */
  analysing: boolean;
}

const EMPTY: GameAnalyses = { games: new Map(), seriousYear: 0, analyses: new Map(), waiting: 0, loaded: false, analysing: false };
let snapshot = EMPTY;
let scope = '';
let since = '';
let running: Promise<void> | null = null;
let again = false;
const listeners = new Set<() => void>();
const publish = (next: GameAnalyses) => {
  snapshot = next;
  listeners.forEach((listener) => listener());
};

// Le serveur borne une demande à 200 clés.
const KEYS_PER_REQUEST = 200;

const fullGameOf = (game: ApiFullGame): FullGame => ({
  key: `${game.source}:${game.id}`,
  side: game.color === 'white' ? 'w' : 'b',
  moves: game.moves.split(' ').filter(Boolean),
  clocks: game.clocks ?? undefined,
  initial: game.initial ?? undefined,
  increment: game.increment ?? undefined,
  score: game.score === 1 ? 1 : game.score === 0 ? 0 : 0.5,
  playedAt: game.playedAt,
});

function analyse(game: FullGame): Promise<Evaluation[]> {
  const chess = new Chess();
  const fens = [chess.fen()];
  for (const san of game.moves) {
    chess.move(san);
    fens.push(chess.fen());
  }
  return analysePositions(fens, terminal);
}

async function run(id: string) {
  // Les parties de plus de 12 mois n'ont pas été relues en entier à l'import : ni pendules, ni fin au-delà du coup 40.
  const yearAgo = new Date();
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  const year = yearAgo.toISOString().slice(0, 10);
  const from = [since, year].sort()[0];
  const { data } = await api.get<{ games: ApiFullGame[] }>('/v2/games/full', { params: { since: from } });
  if (scope !== id) return;
  const all = data.games.map(fullGameOf);
  const games = analysisWindow(all, since, year);
  // Ce que pèsent les parties sérieuses parmi toutes celles de l'année : les points faibles se comparent sur la même base.
  const seriousYear = all.filter((game) => isSerious(game) && game.playedAt >= year).length;
  const stored: StoredAnalysis[] = [];
  for (let from = 0; from < games.length; from += KEYS_PER_REQUEST) {
    const keys = games.slice(from, from + KEYS_PER_REQUEST).map((game) => game.key);
    const { data: page } = await api.get<{ analyses: StoredAnalysis[] }>('/v2/analyses', { params: { keys: keys.join(',') } });
    stored.push(...page.analyses);
  }
  if (scope !== id) return;
  const analyses = usableAnalyses(games, stored, ANALYSIS_ENGINE.name);
  const todo = toAnalyse(games, analyses);
  publish({ games: new Map(games.map((game) => [game.key, game])), seriousYear, analyses, waiting: todo.length, loaded: true, analysing: todo.length > 0 });
  // Un téléphone sans moteur lit les analyses faites ailleurs et n'en commence aucune.
  if (!todo.length || !(await analyserStarted())) return;
  for (const [done, game] of todo.entries()) {
    // Un import vient d'apporter des parties : la passe suivante repart de la plus récente.
    if (again) return;
    const positions = await analyse(game);
    if (scope !== id) return;
    const [source, sourceId] = [game.key.slice(0, game.key.indexOf(':')), game.key.slice(game.key.indexOf(':') + 1)];
    // Gardée ou non, l'analyse sert dès maintenant ; ratée, elle sera refaite à la prochaine visite.
    await api.put(`/v2/analyses/${source}/${encodeURIComponent(sourceId)}`, { engine: ANALYSIS_ENGINE.name, positions }).catch(() => undefined);
    if (scope !== id) return;
    publish({ ...snapshot, analyses: new Map(snapshot.analyses).set(game.key, positions), waiting: todo.length - done - 1 });
  }
}

/**
 * Analyse en tâche de fond les parties sérieuses du joueur (`analysisWindow`, `since` : la naissance du répertoire) qui n'ont pas d'analyse gardée, la plus
 * récente d'abord, et les garde sur le serveur. Rappelée après un import, elle reprend une fois la passe en cours finie.
 */
export function startGameAnalyses(id: string, from: string) {
  if (scope !== id) {
    scope = id;
    publish(EMPTY);
  }
  since = from;
  if (running) {
    again = true;
    return;
  }
  running = run(id)
    .catch(() => undefined)
    .finally(() => {
      running = null;
      if (scope === id) publish({ ...snapshot, loaded: true, analysing: false });
      if (again) {
        again = false;
        startGameAnalyses(scope, since);
      }
    });
}

/** Une source sans analyses gardées (la démo) : rien à lire, le Check n'attend pas le moteur. */
export function skipGameAnalyses(id: string) {
  scope = id;
  again = false;
  publish({ ...EMPTY, loaded: true });
}

export function useGameAnalyses(): GameAnalyses {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
}
