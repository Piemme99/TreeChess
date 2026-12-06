import { Chess } from 'chess.js';
import { useSyncExternalStore } from 'react';
import { api } from '../../../services/api';
import type { Evaluation } from '../domain/diagnosis';
import type { FullGame } from '../domain/fullGame';
import { analyseInBackground, engineStarted } from '../services/engine';
import { ANALYSIS_ENGINE } from './engineSetting';
import { toAnalyse, usableAnalyses, type StoredAnalysis } from './toAnalyse';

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
  /** Les parties sérieuses depuis la naissance du répertoire, par clé. */
  games: ReadonlyMap<string, FullGame>;
  /** Leurs analyses connues, une position avant chaque coup plus la dernière. */
  analyses: ReadonlyMap<string, Evaluation[]>;
  /** Parties encore à analyser sur cet appareil. */
  waiting: number;
}

const EMPTY: GameAnalyses = { games: new Map(), analyses: new Map(), waiting: 0 };
let snapshot = EMPTY;
let scope = '';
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

async function analyse(game: FullGame): Promise<Evaluation[]> {
  const chess = new Chess();
  const fens = [chess.fen()];
  for (const san of game.moves) {
    chess.move(san);
    fens.push(chess.fen());
  }
  const positions: Evaluation[] = [];
  for (const fen of fens) positions.push(await analyseInBackground(fen, ANALYSIS_ENGINE.nodes));
  return positions;
}

async function run(id: string, since: string) {
  const { data } = await api.get<{ games: ApiFullGame[] }>('/v2/games/full', { params: { since } });
  if (scope !== id) return;
  const games = data.games.map(fullGameOf);
  const stored: StoredAnalysis[] = [];
  for (let from = 0; from < games.length; from += KEYS_PER_REQUEST) {
    const keys = games.slice(from, from + KEYS_PER_REQUEST).map((game) => game.key);
    const { data: page } = await api.get<{ analyses: StoredAnalysis[] }>('/v2/analyses', { params: { keys: keys.join(',') } });
    stored.push(...page.analyses);
  }
  if (scope !== id) return;
  const analyses = usableAnalyses(games, stored, ANALYSIS_ENGINE.name);
  const todo = toAnalyse(games, analyses);
  publish({ games: new Map(games.map((game) => [game.key, game])), analyses, waiting: todo.length });
  // Un téléphone sans moteur lit les analyses faites ailleurs et n'en commence aucune.
  if (!todo.length || (await engineStarted()) === 'failed') return;
  for (const [done, game] of todo.entries()) {
    const positions = await analyse(game);
    if (scope !== id) return;
    const [source, sourceId] = [game.key.slice(0, game.key.indexOf(':')), game.key.slice(game.key.indexOf(':') + 1)];
    // Gardée ou non, l'analyse sert dès maintenant ; ratée, elle sera refaite à la prochaine visite.
    await api.put(`/v2/analyses/${source}/${encodeURIComponent(sourceId)}`, { engine: ANALYSIS_ENGINE.name, positions }).catch(() => undefined);
    publish({ ...snapshot, analyses: new Map(snapshot.analyses).set(game.key, positions), waiting: todo.length - done - 1 });
  }
}

/**
 * Analyse en tâche de fond les parties sérieuses du joueur jouées depuis `since` qui n'ont pas d'analyse gardée, la plus
 * récente d'abord, et les garde sur le serveur. Rappelée après un import, elle reprend une fois la passe en cours finie.
 */
export function startGameAnalyses(id: string, since: string) {
  if (scope !== id) {
    scope = id;
    publish(EMPTY);
  }
  if (running) {
    again = true;
    return;
  }
  running = run(id, since)
    .catch(() => undefined)
    .finally(() => {
      running = null;
      if (again && scope === id) {
        again = false;
        startGameAnalyses(id, since);
      }
    });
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
