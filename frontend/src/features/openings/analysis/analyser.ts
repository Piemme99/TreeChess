import { STOCKFISH_WORKER_PATH } from '../../../services/stockfishConfig';
import { MATE_CP, type Evaluation } from '../domain/diagnosis';
import { whenEngineIdle } from '../services/engine';
import { ANALYSIS_ENGINE } from './engineSetting';

// Un moteur à part pour l'analyse des parties : un seul thread et une table vidée à chaque partie, pour qu'une partie
// analysée deux fois, ici ou sur un autre appareil, donne la même analyse (mesuré : à 4 threads, non).
const BOOT_TIMEOUT = 20_000;

let worker: Worker | null = null;
let started: Promise<boolean> | null = null;
let onLine: ((line: string) => void) | null = null;
let abort: ((error: Error) => void) | null = null;

// Un worker qui plante en cours de route : la recherche en cours échoue, le prochain appel en redémarre un.
function crash() {
  worker?.terminate();
  worker = null;
  started = null;
  onLine = null;
  abort?.(new Error('engine crashed'));
  abort = null;
}

/** Le moteur d'analyse, démarré une fois ; `false` s'il ne démarre pas sur cet appareil. */
function start(): Promise<boolean> {
  started ??= new Promise((resolve) => {
    if (typeof Worker === 'undefined') return resolve(false);
    try {
      worker = new Worker(STOCKFISH_WORKER_PATH);
    } catch {
      return resolve(false);
    }
    const timer = window.setTimeout(() => {
      worker?.terminate();
      resolve(false);
    }, BOOT_TIMEOUT);
    worker.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
      crash();
    };
    worker.onmessage = ({ data }: MessageEvent) => {
      if (typeof data !== 'string') return;
      if (data === 'uciok') {
        worker!.postMessage('setoption name Threads value 1');
        worker!.postMessage('setoption name Hash value 32');
        worker!.postMessage('isready');
      } else if (data === 'readyok' && !onLine) {
        window.clearTimeout(timer);
        resolve(true);
      } else onLine?.(data);
    };
    worker.postMessage('uci');
  });
  return started;
}

function search(fen: string): Promise<Evaluation> {
  return new Promise((resolve, reject) => {
    abort = reject;
    let last: { cp: number; mate?: number } | null = null;
    onLine = (line) => {
      if (line.startsWith('info depth') && line.includes(' score ')) {
        const match = line.match(/score (cp|mate) (-?\d+)/);
        if (match) {
          const value = Number(match[2]);
          last = match[1] === 'cp' ? { cp: value } : { cp: value > 0 ? MATE_CP : -MATE_CP, mate: value };
        }
      } else if (line.startsWith('bestmove')) {
        onLine = null;
        abort = null;
        const white = fen.split(' ')[1] === 'w' ? 1 : -1;
        const best = line.split(' ')[1];
        const evaluation: Evaluation = { cp: (last?.cp ?? 0) * white };
        if (last?.mate !== undefined) evaluation.mate = last.mate * white;
        if (best && best !== '(none)') evaluation.best = best;
        resolve(evaluation);
      }
    };
    worker!.postMessage(`position fen ${fen}`);
    worker!.postMessage(`go nodes ${ANALYSIS_ENGINE.nodes}`);
  });
}

/** `false` si le moteur ne démarre pas sur cet appareil : on n'y lance alors aucune analyse. */
export const analyserStarted = start;

/**
 * Analyse les positions d'une partie dans l'ordre, chacune une fois que l'échiquier du joueur n'attend plus rien du
 * moteur. `terminal` donne l'évaluation d'une position sans coup légal, que Stockfish évalue mal.
 */
export async function analysePositions(fens: readonly string[], terminal: (fen: string) => Evaluation | null): Promise<Evaluation[]> {
  if (!(await start())) throw new Error('engine unavailable');
  worker!.postMessage('ucinewgame');
  const positions: Evaluation[] = [];
  for (const fen of fens) {
    const known = terminal(fen);
    if (known) {
      positions.push(known);
      continue;
    }
    await whenEngineIdle();
    positions.push(await search(fen));
  }
  return positions;
}
