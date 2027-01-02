import { useReducedMotion } from 'framer-motion';
import { useEffect, useEffectEvent, useState } from 'react';
import type { Candidates } from '../checks/useCandidates';
import { uciToSan } from '../domain/diagnosis';
import { isPlayerMove } from '../domain/openingTree';
import type { Side } from '../domain/playedGame';
import type { TreeWalk } from '../tree/useTreeWalk';
import { likelyReply } from './flow';

// Le temps de lire chaque coup (PMG) ; au-delà de dix coups, la ligne accélère pour tenir en six secondes.
const WHOLE_LINE = 6000;
const SLOWEST = 600;
// Le temps de voir son coup posé avant que l'adversaire réponde.
const REPLY_PAUSE = 500;

const keyOf = (path: readonly string[]) => path.join(' ');

/**
 * Les coups qui se jouent devant le joueur : la ligne du point à son ouverture, puis la réponse de l'adversaire après chacun de
 * ses coups. Dès qu'il prend la main (reculer, avancer, aller à un coup), plus rien ne se joue tout seul avant son prochain coup.
 */
export function useLinePlayer(walk: TreeWalk) {
  const still = useReducedMotion();
  const { side, path } = walk;
  const [line, setLine] = useState<readonly string[] | null>(null);
  /** La position où l'adversaire doit répondre. */
  const [awaiting, setAwaiting] = useState<string | null>(null);
  const expectReply = (to: Side, at: readonly string[]) => setAwaiting(isPlayerMove(to, at.length + 1) ? null : keyOf(at));

  const advance = useEffectEvent(() => {
    if (!line) return;
    const next = line.slice(0, path.length + 1);
    walk.walk(next);
    if (next.length < line.length) return;
    setLine(null);
    expectReply(side, next);
  });
  useEffect(() => {
    if (!line) return;
    const timer = setTimeout(advance, Math.min(SLOWEST, WHOLE_LINE / line.length));
    return () => clearTimeout(timer);
  }, [line, path]);

  const stop = () => {
    setLine(null);
    setAwaiting(null);
  };
  const byHand = <A extends unknown[]>(go: (...args: A) => void) => (...args: A) => {
    stop();
    go(...args);
  };
  return {
    playing: line !== null,
    awaiting: awaiting === keyOf(path),
    /** Joue la ligne depuis le début, ou la pose d'un coup quand le joueur préfère moins de mouvement. */
    start: (to: Side, whole: readonly string[]) => {
      const animated = !still && whole.length > 0;
      walk.open(to, whole, animated ? [] : whole);
      setLine(animated ? whole : null);
      if (animated) setAwaiting(null);
      else expectReply(to, whole);
    },
    /** Pose une ligne sans rien jouer derrière. */
    put: byHand(walk.open),
    play: (san: string) => {
      // Un coup joué avant la fin de la ligne n'est pas une réponse au point : il l'y amène.
      if (line) {
        walk.walk(line);
        setLine(null);
        expectReply(side, line);
        return;
      }
      const next = [...path, san];
      walk.walk(next);
      expectReply(side, next);
    },
    /** La même promenade, à la main du joueur. */
    hand: { ...walk, walk: byHand(walk.walk), back: byHand(walk.back), forward: walk.forward && byHand(walk.forward), toEnd: walk.toEnd && byHand(walk.toEnd) } satisfies TreeWalk,
  };
}

/** L'adversaire répond tout seul, une fois l'explorateur revenu ; là où personne n'est passé, il joue le coup du moteur. */
export function useReply(awaiting: boolean, fen: string, { explorer, rows, here }: Pick<Candidates, 'explorer' | 'rows' | 'here'>, play: (san: string) => void) {
  const san = awaiting && explorer !== 'asking' ? (likelyReply(rows) ?? uciToSan(fen, here?.best) ?? undefined) : undefined;
  const reply = useEffectEvent(() => san && play(san));
  useEffect(() => {
    if (!san) return;
    const timer = setTimeout(reply, REPLY_PAUSE);
    return () => clearTimeout(timer);
  }, [san]);
}
