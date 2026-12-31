import { useMemo, useState } from 'react';
import { draftStart, takeBack, type DraftMove } from '../domain/addition';
import { draftAlongGame } from '../domain/gameAlong';
import type { GameCheck } from '../domain/gameCheck';
import { isPlayerMove } from '../domain/openingTree';
import type { GameScore, PlayedGame, Side } from '../domain/playedGame';
import { replayLine } from '../position/replay';
import type { CheckedGame } from './checkedGame';

export type Deviation = Extract<GameCheck, { kind: 'left' | 'uncovered' }>;

/** D'où part une construction : un contrôle de partie, une priorité, ou n'importe quelle position de l'arbre. */
export interface BuildOrigin {
  side: Side;
  /** La position d'où le joueur construit. */
  start: readonly string[];
  /** Les coups déjà dans l'ajout avant qu'il ne joue : le coup adverse imprévu, ou une ligne jouée hors répertoire. */
  given: readonly (readonly string[])[];
  /** Le coup du joueur jugé depuis `start`, là où il a quitté le répertoire. */
  played?: string;
  /** Le joueur garde `played` : l'ajout part de là. */
  keep: boolean;
  /** Ce que le joueur a répondu dans la partie au coup adverse imprévu : s'il en choisit un autre, la partie ne revient à trancher que si le moteur reproche ce coup. */
  reply?: string;
  /** Le titre de la construction quand elle a un but précis (une priorité à travailler). */
  heading?: string;
  /** La partie d'où part la construction : elle reste sous les yeux pendant qu'on prépare. */
  game?: { key?: string; moves: readonly string[]; playedAt?: string; score?: GameScore };
}

export function originOf(checked: CheckedGame & { check: Deviation }, keep = false): BuildOrigin {
  const { game, check } = checked;
  if (check.kind === 'uncovered') {
    // Le coup adverse imprévu entre au répertoire avec la réponse : c'est lui qu'on prépare.
    const start = game.moves.slice(0, check.ply + 1);
    return { side: game.side, start, given: [start], keep: false, reply: game.moves[check.ply + 1], game };
  }
  return { side: game.side, start: game.moves.slice(0, check.ply), given: [], played: check.played, keep, game };
}

/** Construire depuis une position de l'arbre, `path` pouvant déjà dépasser le répertoire de quelques coups. */
export function originAt(side: Side, known: readonly string[], path: readonly string[]): BuildOrigin {
  const given = path.slice(known.length).map((_, index) => path.slice(0, known.length + index + 1));
  return { side, start: known, given, keep: false };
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

/** Ce que le joueur a joué au bout de cette ligne, et ses points, par coup. */
export function habitsAt(games: readonly PlayedGame[], path: readonly string[]) {
  const mine = new Map<string, number>();
  const minePoints = new Map<string, number>();
  for (const played of games) {
    if (!path.every((san, index) => played.moves[index] === san)) continue;
    const next = played.moves[path.length];
    if (!next) continue;
    mine.set(next, (mine.get(next) ?? 0) + 1);
    minePoints.set(next, (minePoints.get(next) ?? 0) + played.score);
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
