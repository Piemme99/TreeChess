import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { ENGINE_DEPTH } from '../checks/useCandidates';
import type { Addressed } from '../domain/addressed';
import type { LostGame } from '../domain/lostGames';
import type { PlayedGame, Side } from '../domain/playedGame';
import type { Priority } from '../domain/priorities';
import { positionKey } from '../domain/repertoire';
import type { GapScan } from '../gaps/useGaps';
import { replayLine } from '../position/replay';
import { useEvaluations } from '../services/engine';
import type { SessionStep } from '../session/steps';
import { useEngineBlind } from '../session/useJudgedSteps';
import type { useReplayedSession } from '../session/useReplayedSession';
import { judgeStep, verdictFens } from '../session/verdict';
import { findByPosition, type MapNode } from '../tree/repertoireMap';
import type { TreeWalk } from '../tree/useTreeWalk';
import { readStored, writeStored } from '../workshop/storage';
import { answeredPlaces, backlogOf, currentOf, isSkipped, openSteps, stillAsked, type Answer, type BacklogItem, type Skipped } from './queue';

type Replayed = ReturnType<typeof useReplayedSession>;

const NO_STEPS: SessionStep[] = [];

/** Les écarts des jours d'avant que rien n'a réglés, jugés au fil du moteur ; ceux du dernier jour joué le sont déjà. */
function useOlderSteps(active: boolean, { lived, recent, ignored, replay }: Pick<Replayed, 'lived' | 'recent' | 'ignored' | 'replay'>) {
  const older = useMemo(() => {
    if (!active) return NO_STEPS;
    const year = new Set<PlayedGame>(recent);
    return openSteps(lived.filter(({ game }) => year.has(game)), ignored).filter((step) => step.games[0].game.playedAt < replay.day);
  }, [active, lived, recent, ignored, replay.day]);
  const fens = useMemo(() => older.filter((step) => step.kind === 'left').flatMap((step) => [...verdictFens(step).values()]), [older]);
  const evaluations = useEvaluations(fens, ENGINE_DEPTH, active);
  const blind = useEngineBlind();
  return useMemo(() => {
    const steps = older.map((step) => (step.kind === 'left' ? { ...step, verdict: judgeStep(step, evaluations) } : step)).filter((step) => blind || step.kind !== 'left' || step.verdict);
    return { steps, judging: steps.length < older.length };
  }, [older, evaluations, blind]);
}

/** Les points passés, gardés avec les autres décisions du joueur. */
function useSkipped() {
  const [skipped, setSkipped] = useState<Skipped>(() => JSON.parse(readStored('backlog-skipped') ?? '{}'));
  useEffect(() => writeStored('backlog-skipped', JSON.stringify(skipped)), [skipped]);
  const mark = (place: string, day: string | null) =>
    setSkipped((current) => {
      const next = { ...current };
      if (day) next[place] = day;
      else delete next[place];
      return next;
    });
  return { skipped, mark, clear: () => setSkipped({}) };
}

/**
 * L'onglet Backlog : un point à la fois, le plus coûteux d'abord. Chaque point s'ouvre sur sa position et se règle avec sa carte
 * habituelle ; réglé, il quitte la liste et le suivant s'ouvre tout seul.
 */
export function useBacklog({
  active,
  replayed,
  mistakes,
  addressed,
  read,
  weak,
  scan,
  maps,
  walk,
  toTop,
}: {
  active: boolean;
  replayed: Replayed;
  /** Toutes les erreurs d'ouverture, et celles déjà traitées. */
  mistakes: readonly LostGame[];
  addressed: Addressed;
  /** Les parties analysées sont lues : avant, le premier point pourrait ne pas être le plus lourd. */
  read: boolean;
  weak: readonly Priority[];
  scan: GapScan;
  maps: Record<Side, MapNode>;
  walk: TreeWalk;
  toTop: () => void;
}) {
  const { deviations, judging, stopped, recent, replay, lived, ignored, repertoires } = replayed;
  const older = useOlderSteps(active, replayed);
  const { skipped, mark, clear } = useSkipped();
  const [opened, setOpened] = useState<readonly string[]>([]);
  const steps = useMemo(
    () => (active ? stillAsked([...deviations, ...older.steps], repertoires, (side, position) => findByPosition(maps[side], position) !== undefined) : NO_STEPS),
    [active, deviations, older.steps, repertoires, maps],
  );
  const answered = useMemo(() => (active ? answeredPlaces(lived, ignored, mistakes, addressed) : new Map<string, Answer>()), [active, lived, ignored, mistakes, addressed]);
  const all = useMemo(() => {
    if (!active) return [];
    const games = { w: recent.filter((game) => game.side === 'w').length, b: recent.filter((game) => game.side === 'b').length };
    const open = mistakes.filter(({ game }) => !(game.key in addressed));
    return backlogOf({ mistakes: open, steps, weak, gaps: scan.gaps, stopped, answered, games }, opened);
  }, [active, mistakes, addressed, steps, weak, scan.gaps, stopped, answered, recent, opened]);
  const items = useMemo(() => all.filter((item) => !isSkipped(item, skipped)), [all, skipped]);

  const ready = active && read;
  const current: BacklogItem | undefined = ready ? currentOf(items, opened) : undefined;
  const open = (item: BacklogItem) => {
    // Un point posé par une partie se tranche sur la carte, où une autre suite de coups peut mener à sa position.
    const node = item.kind === 'settle' || item.kind === 'stopped' ? findByPosition(maps[item.side], item.shown) : undefined;
    if (node) walk.goTo(item.side, node.key, true);
    else walk.open(item.side, item.line);
    walk.setLead(item.kind === 'weak' ? 'priority' : 'settle');
    toTop();
  };
  const follow = useEffectEvent(() => {
    if (!current) return;
    setOpened((known) => (known.includes(current.id) ? known : [...known, current.id]));
    open(current);
  });
  const currentId = current?.id;
  useEffect(() => {
    if (currentId) follow();
  }, [currentId]);

  const here = useMemo(() => (active ? positionKey(replayLine(walk.path).fens[walk.path.length]) : ''), [active, walk.path]);
  return {
    current,
    /** L'échiquier est sur la position du point. */
    onIt: current !== undefined && walk.side === current.side && here === current.shown,
    left: items.length,
    skipped: all.length - items.length,
    /** D'autres points peuvent encore arriver : le moteur juge, l'explorateur répond. */
    looking: !read || judging || older.judging || (!scan.done && !scan.unavailable),
    back: () => current && open(current),
    /** Passe au suivant ; rend de quoi annuler. */
    skip: (item: BacklogItem) => {
      // Le plus tardif des deux : une partie datée d'après aujourd'hui (fuseau, démo) rendrait le point impossible à passer.
      mark(item.place, [replay.today, item.last ?? ''].sort().at(-1)!);
      return () => mark(item.place, null);
    },
    seeSkipped: () => {
      setOpened([]);
      clear();
    },
  };
}
