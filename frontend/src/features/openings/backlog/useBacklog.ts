import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { ENGINE_DEPTH } from '../checks/useCandidates';
import type { Addressed } from '../domain/addressed';
import type { LostGame } from '../domain/lostGames';
import type { PlayedGame, Side } from '../domain/playedGame';
import type { Priority } from '../domain/priorities';
import type { GapScan } from '../gaps/useGaps';
import { useEvaluations } from '../services/engine';
import { useEngineBlind } from '../session/useJudgedSteps';
import type { useReplayedSession } from '../session/useReplayedSession';
import { judgeStep, verdictFens } from '../session/verdict';
import { findByPosition, type MapNode } from '../tree/repertoireMap';
import { readStored, writeStored } from '../workshop/storage';
import { openingOf, openingsOf, pointsOf } from './openings';
import { answeredPlaces, backlogOf, currentOf, isSkipped, openSteps, stillAsked, type BacklogItem, type Skipped } from './queue';

type Replayed = ReturnType<typeof useReplayedSession>;

/** Les écarts des jours d'avant que rien n'a réglés, jugés au fil du moteur ; ceux du dernier jour joué le sont déjà. */
function useOlderSteps({ lived, recent, ignored, replay }: Pick<Replayed, 'lived' | 'recent' | 'ignored' | 'replay'>) {
  const older = useMemo(() => {
    const year = new Set<PlayedGame>(recent);
    return openSteps(lived.filter(({ game }) => year.has(game)), ignored).filter((step) => step.games[0].game.playedAt < replay.day);
  }, [lived, recent, ignored, replay.day]);
  const fens = useMemo(() => older.filter((step) => step.kind === 'left').flatMap((step) => [...verdictFens(step).values()]), [older]);
  const evaluations = useEvaluations(fens, ENGINE_DEPTH);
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
 * L'onglet Backlog : un point à la fois, le plus coûteux d'abord. Le joueur passe au suivant quand il le décide (`pass`), et le
 * suivant s'ouvre tout seul (`onOpen`).
 */
export function useBacklog({
  replayed,
  mistakes,
  addressed,
  read,
  weak,
  scan,
  maps,
  onOpen,
}: {
  replayed: Replayed;
  /** Toutes les erreurs d'ouverture, et celles déjà traitées. */
  mistakes: readonly LostGame[];
  addressed: Addressed;
  /** Les parties analysées sont lues : avant, le premier point pourrait ne pas être le plus lourd. */
  read: boolean;
  weak: readonly Priority[];
  scan: GapScan;
  maps: Record<Side, MapNode>;
  onOpen: (item: BacklogItem) => void;
}) {
  const { deviations, judging, stopped, recent, replay, lived, ignored, repertoires } = replayed;
  const older = useOlderSteps(replayed);
  const { skipped, mark, clear } = useSkipped();
  const [opened, setOpened] = useState<readonly string[]>([]);
  // Le répertoire met un instant à suivre (les trous se recomptent) : un point quitté ne revient pas entre-temps.
  const [passed, setPassed] = useState<ReadonlySet<string>>(new Set());
  /** L'ouverture que le joueur a choisi de traiter ; sans elle, le plus coûteux d'abord. */
  const [chosen, setChosen] = useState<string | null>(null);
  const table = useOpeningTable();
  const steps = useMemo(
    () => stillAsked([...deviations, ...older.steps], repertoires, (side, position) => findByPosition(maps[side], position) !== undefined),
    [deviations, older.steps, repertoires, maps],
  );
  const answered = useMemo(() => answeredPlaces(lived, ignored, mistakes, addressed), [lived, ignored, mistakes, addressed]);
  const all = useMemo(() => {
    const games = { w: recent.filter((game) => game.side === 'w').length, b: recent.filter((game) => game.side === 'b').length };
    const open = mistakes.filter(({ game }) => !(game.key in addressed));
    return backlogOf({ mistakes: open, steps, weak, gaps: scan.gaps, stopped, answered, games }, opened);
  }, [mistakes, addressed, steps, weak, scan.gaps, stopped, answered, recent, opened]);
  const waiting = useMemo(() => all.filter((item) => isSkipped(item, skipped)).length, [all, skipped]);
  const items = useMemo(() => all.filter((item) => !isSkipped(item, skipped) && !passed.has(item.id)), [all, skipped, passed]);

  const openings = useMemo(() => (table ? openingsOf(items, table) : []), [items, table]);
  const points = useMemo(() => pointsOf(items, chosen, table), [items, chosen, table]);

  const current: BacklogItem | undefined = read ? currentOf(points, opened) : undefined;
  const here = current && table ? openingOf(current, table).key : undefined;
  const first = (id: string) => setOpened((known) => [id, ...known.filter((other) => other !== id)]);
  const follow = useEffectEvent(() => {
    if (!current) return;
    setOpened((known) => (known.includes(current.id) ? known : [...known, current.id]));
    // L'ouverture choisie est finie : celle qui suit la remplace, pour ne pas y revenir si un point y arrive encore.
    if (chosen && here) setChosen(here);
    onOpen(current);
  });
  const currentId = current?.id;
  useEffect(() => {
    if (currentId) follow();
  }, [currentId]);

  return {
    current,
    left: items.length,
    openings,
    chosen,
    /** L'ouverture du point sous les yeux. */
    here,
    choose: (opening: string | null) => {
      // Le point ouvert reste tant qu'il est de l'ouverture choisie.
      if (current) first(current.id);
      setChosen(opening);
    },
    skipped: waiting,
    /** D'autres points peuvent encore arriver : le moteur juge, l'explorateur répond. */
    looking: !read || judging || older.judging || (!scan.done && !scan.unavailable),
    /** Passe au suivant, le point réglé ou remis derrière les autres ; rend de quoi annuler. */
    pass: (item: BacklogItem, settled: boolean) => {
      setPassed((known) => new Set(known).add(item.id));
      // Le plus tardif des deux : une partie datée d'après aujourd'hui (fuseau, démo) rendrait le point impossible à passer.
      if (!settled) mark(item.place, [replay.today, item.last ?? ''].sort().at(-1)!);
      return () => {
        setPassed((known) => new Set([...known].filter((id) => id !== item.id)));
        if (!settled) mark(item.place, null);
        // Il revient sous les yeux, même si le joueur est passé à une autre ouverture.
        first(item.id);
        if (table) setChosen((opening) => opening && openingOf(item, table).key);
      };
    },
    seeSkipped: () => {
      setOpened([]);
      setPassed(new Set());
      clear();
    },
  };
}
