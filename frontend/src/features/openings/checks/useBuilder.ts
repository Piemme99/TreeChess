import { useMemo, useState } from 'react';
import { draftStart, takeBack, type DraftMove } from '../domain/addition';
import { draftAlongGame } from '../domain/gameAlong';
import type { GameCheck } from '../domain/gameCheck';
import { isPlayerMove } from '../domain/openingTree';
import type { GameScore, PlayedGame, Side } from '../domain/playedGame';
import { positionKey } from '../domain/repertoire';
import { replayLine } from '../position/replay';

export type Deviation = Extract<GameCheck, { kind: 'left' | 'uncovered' }>;

/** D'où part une construction : l'écart d'une partie d'entraînement (Practice), ou un coup à changer (Review). */
export interface BuildOrigin {
  side: Side;
  /** La position d'où le joueur construit. */
  start: readonly string[];
  /** Les coups déjà dans l'ajout avant qu'il ne joue : le coup adverse imprévu. */
  given: readonly (readonly string[])[];
  /** Le coup du joueur jugé depuis `start`, là où il a quitté le répertoire. */
  played?: string;
  /** Le joueur garde `played` : l'ajout part de là. */
  keep: boolean;
  /** Ce que le joueur a répondu dans la partie au coup adverse imprévu : s'il en choisit un autre, la partie ne revient à trancher que si le moteur reproche ce coup. */
  reply?: string;
  /** La partie d'où part la construction : elle reste sous les yeux pendant qu'on prépare. */
  game?: { key?: string; moves: readonly string[]; playedAt?: string; score?: GameScore };
}

export interface Builder {
  origin: BuildOrigin;
  /** La position d'où le joueur construit : avant son coup, ou après le coup adverse imprévu. */
  start: readonly string[];
  path: readonly string[];
  fen: string;
  playerToMove: boolean;
  draft: readonly DraftMove[];
  /** Ce que le joueur a lui-même joué depuis la position courante dans ses parties. */
  mine: ReadonlyMap<string, number>;
  /** Ses points dans ces parties, par coup (1 la victoire, ½ la nulle). */
  minePoints: ReadonlyMap<string, number>;
  /** Le joueur garde le coup de la partie : l'ajout part de là. */
  kept: boolean;
  /** Au moins un coup du joueur : le coup adverse imprévu seul ne fait pas un ajout. */
  complete: boolean;
  play: (san: string) => void;
  /** Va à une position du brouillon, sans rien retirer : c'est ainsi qu'on ouvre une branche. */
  goTo: (path: readonly string[]) => void;
  /** Rejoue la partie d'où part la construction jusqu'à son coup `ply` : ses coups manquants entrent au brouillon. */
  playGame: (ply: number) => void;
  /** Navigation au clavier, comme sur Lichess : un coup en arrière ou en avant, le départ, le bout de la ligne. */
  navigate: (direction: 'back' | 'forward' | 'start' | 'end') => void;
  undo: (() => void) | undefined;
}

/** Une position qu'on regarde avec ses coups possibles : en construction, ou en se promenant sur l'arbre. */
export type Explored = Pick<Builder, 'start' | 'path' | 'fen' | 'playerToMove' | 'mine' | 'minePoints' | 'play'> & { origin: Pick<BuildOrigin, 'side' | 'reply'> };

/** Les coups de chaque camp, sans leur ordre : deux lignes qui transposent ont joué les mêmes. */
const movesPlayed = (line: readonly string[]) => [0, 1].map((turn) => line.filter((_, ply) => ply % 2 === turn).sort().join(' ')).join('/');

/**
 * Ce que le joueur a joué dans la position au bout de cette ligne, et ses points, par coup, quel que soit l'ordre des coups qui
 * l'y a mené. Rejouer chaque partie coûterait des secondes : seules le sont celles qui ont joué les mêmes coups autrement.
 */
export function habitsAt(games: readonly PlayedGame[], path: readonly string[]) {
  const mine = new Map<string, number>();
  const minePoints = new Map<string, number>();
  const length = path.length;
  const played = movesPlayed(path);
  const position = positionKey(replayLine(path).fens[length]);
  const reached = new Map<string, boolean>();
  const transposes = (line: readonly string[]) => {
    if (movesPlayed(line) !== played) return false;
    const key = line.join(' ');
    if (!reached.has(key)) reached.set(key, positionKey(replayLine(line).fens[length]) === position);
    return reached.get(key)!;
  };
  for (const { moves, score } of games) {
    const next = moves[length];
    if (!next || !(path.every((san, index) => moves[index] === san) || transposes(moves.slice(0, length)))) continue;
    mine.set(next, (mine.get(next) ?? 0) + 1);
    minePoints.set(next, (minePoints.get(next) ?? 0) + score);
  }
  return { mine, minePoints };
}

export function useBuilder(origin: BuildOrigin, games: readonly PlayedGame[]): Builder {
  const { side, start, given, played, keep } = origin;
  const [initial] = useState(() => draftStart(given, keep && played ? [...start, played] : undefined));
  const [draft, setDraft] = useState<readonly DraftMove[]>(initial.draft);
  const [path, setPath] = useState<readonly string[]>(() => (draft.at(-1)?.path ?? start));
  const [steps, setSteps] = useState<readonly number[]>(initial.steps);
  const extend = (next: readonly DraftMove[]) => {
    if (next.length === draft.length) return;
    setSteps([...steps, draft.length]);
    setDraft(next);
  };

  const fen = useMemo(() => replayLine(path).fens[path.length], [path]);
  const playerToMove = (fen.split(' ')[1] === 'w') === (side === 'w');
  const { mine, minePoints } = useMemo(() => habitsAt(games, path), [games, path]);

  const play = (san: string) => {
    const next = [...path, san];
    const key = next.join(' ');
    if (!draft.some((move) => move.path.join(' ') === key)) {
      extend([...draft, { path: next, source: mine.has(san) ? 'habit' : 'level' }]);
    }
    setPath(next);
  };

  const playGame = (ply: number) => {
    const game = origin.game?.moves;
    if (!game) return;
    extend(draftAlongGame(draft, game, start.length, ply));
    setPath(game.slice(0, Math.max(ply, start.length)));
  };

  // En avant, on suit la branche jouée en dernier depuis la position.
  const next = (from: readonly string[]) => {
    const key = from.join(' ');
    const children = draft.filter((move) => move.path.length === from.length + 1 && move.path.slice(0, -1).join(' ') === key);
    return children.at(-1)?.path;
  };
  const navigate = (direction: 'back' | 'forward' | 'start' | 'end') => {
    if (direction === 'back' && path.length > start.length) setPath(path.slice(0, -1));
    if (direction === 'start') setPath(start);
    if (direction === 'forward') setPath(next(path) ?? path);
    if (direction === 'end') {
      let end = path;
      for (let step = next(end); step; step = next(end)) end = step;
      setPath(end);
    }
  };

  const back = takeBack(draft, steps, start);
  return {
    origin,
    start,
    path,
    fen,
    playerToMove,
    draft,
    mine,
    minePoints,
    kept: keep && played !== undefined,
    // Un coup du joueur au moins : les coups donnés (adverse imprévu, ligne hors répertoire) peuvent déjà en contenir un.
    complete: draft.some((move) => isPlayerMove(side, move.path.length)),
    play,
    playGame,
    goTo: setPath,
    navigate,
    undo: back
      ? () => {
          setDraft(back.draft);
          setSteps(back.steps);
          setPath(back.path);
        }
      : undefined,
  };
}
