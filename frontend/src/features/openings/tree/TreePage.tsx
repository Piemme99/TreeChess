import { MotionConfig } from 'framer-motion';
import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams, type SetURLSearchParams } from 'react-router';
import { BuildSession } from '../checks/BuildSession';
import { DecisiveErrorStep } from '../checks/DecisiveErrorStep';
import { CAUSES } from '../checks/errorSteps';
import { useErrorSession } from '../checks/useErrorSession';
import { originAt } from '../checks/useBuilder';
import { playedLine, type AddedMove, type Addition } from '../domain/addition';
import { levelLabel } from '../domain/level';
import { lichessAt } from '../domain/lichessLink';
import { figurineLine, figurineMove } from '../domain/notation';
import { isPlayerMove } from '../domain/openingTree';
import type { Side } from '../domain/playedGame';
import { canPractiseFrom } from '../domain/practice';
import { shownLine } from '../domain/priorities';
import { positionKey, repertoireMovesAt } from '../domain/repertoire';
import { useGaps } from '../gaps/useGaps';
import { lineThrough, replayLine } from '../position/replay';
import { useWorkedLines } from '../replay/useWorkedLines';
import { useReplayedSession } from '../session/useReplayedSession';
import { useExplorerLevel } from '../source/useExplorerLevel';
import { BottomBar } from '../workshop/BottomBar';
import { PageHeader } from '../workshop/PageHeader';
import { useV2Path, useWayBack } from '../workshop/routes';
import { SideSwitch } from '../workshop/SideSwitch';
import { storedSide } from '../workshop/storedSide';
import { TaskBar } from '../workshop/Task';
import { COLOURS, FONT_FAMILY } from '../workshop/theme';
import { Toast } from '../workshop/Toast';
import { useToast } from '../workshop/useToast';
import { useWide } from '../workshop/useWide';
import { PhonePane } from './PhonePane';
import { PositionPane, type StepActions } from './PositionPane';
import { RepertoireMap } from './RepertoireMap';
import { findByPosition, nodeAlong } from './repertoireMap';
import { storedPanels, storePanels, type Panels } from './panels';
import { TreePanel } from './SidePanel';
import { paneSizes } from './split';
import { SideTabs } from './SideTabs';
import { CheckSummary, GapsLooking, GapSummary, PreparedSummary } from './TaskSummaries';
import { useBuilding, type Building } from './useBuilding';
import { useCheckSession } from './useCheckSession';
import { useDayAnnouncements } from './useDayAnnouncements';
import { useGapTask } from './useGapTask';
import { useRemovals } from './useRemovals';
import { useRepertoireMaps } from './useRepertoireMaps';
import { useTreeKeyboard } from './useTreeKeyboard';
import { useTreeWalk, type Lead } from './useTreeWalk';
import { useWeakTask } from './useWeakTask';
import { WeakWayBack } from './WeakWayBack';
import { useAnalysedGames } from '../analysis/useAnalysedGames';
import { lostGames, type LostGame } from '../domain/lostGames';
import { addressesMistake } from '../domain/addressed';
import { weakWorkedBy, worksOn } from '../domain/worked';
import { BacklogBar, BacklogEmpty } from '../backlog/BacklogBar';
import { useBacklog } from '../backlog/useBacklog';
import { previewHref } from '../points/links';
import { useAddressed } from '../points/useAddressed';
import type { ShownMistake } from '../points/MistakeCard';

/**
 * Le répertoire, et les tâches qui s'y font (docs/flow/target.html) : `?task=check` tranche les positions une à une,
 * `?task=weak&side=…&line=…` travaille une ouverture faible, `?task=gap&side=…&line=…` comble les trous du répertoire.
 * Sans tâche, on parcourt et on étend ; `?game=…` y pose l'erreur d'ouverture de cette partie. `backlog` : l'onglet qui donne
 * les points à régler un par un, sur les mêmes cartes.
 */
export function TreePage({ backlog: inBacklog = false }: { backlog?: boolean }) {
  const replayed = useReplayedSession();
  const { source, replay, known, repertoires, steps, add, remove, forgetIgnored, forgetAdditions } = replayed;
  const { worked, work, unwork } = useWorkedLines();
  const pathOf = useV2Path();
  // Openings envoie une ligne à travailler par l'adresse : /dev/tree?side=b&line=d4 Nf6.
  const [params, setSearch] = useSearchParams();
  // Passer à la faiblesse ou au trou suivant change l'adresse, pas l'endroit où ✕ ramène.
  const { state: origin } = useLocation();
  const navigate = useNavigate();
  const wayBack = useWayBack();
  const setParams: SetURLSearchParams = (next, options) => setSearch(next, { ...options, state: origin });
  const asked = useMemo(
    () => ({ side: params.get('side') === 'b' ? 'b' : params.get('side') === 'w' ? 'w' : storedSide(), line: params.get('line')?.split(' ').filter(Boolean) ?? [] }) as { side: Side; line: string[] },
    [params],
  );
  const task = inBacklog ? null : ((['check', 'weak', 'gap'] as const).find((name) => params.get('task') === name) ?? null);
  const wide = useWide();
  // Au téléphone, tout ce qui change la position remonte en haut : l'échiquier entier et la carte tiennent dans l'écran.
  const scrollUp = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const toTop = () => {
    if (!wide) scrollUp();
  };
  const [panels, setPanels] = useState(storedPanels);
  const arrange = (change: Partial<Panels>) => {
    const next = { ...panels, ...change };
    setPanels(next);
    storePanels(next);
  };
  const { toast, show, close } = useToast();
  const [pinned, setPinned] = useState<readonly string[]>([]);
  const pin = useCallback((lines: readonly string[]) => setPinned((current) => [...current, ...lines]), []);

  const { maps, recent, priorities, toDo } = useRepertoireMaps(known, replay.day, repertoires, steps, source.start, worked);
  const walk = useTreeWalk(maps, asked);
  const { side, root, path, node } = walk;
  const { building, buildPath, build, follow, showLines, habits, shownPreview } = useBuilding({ walk, known, day: replay.day, toTop, scrollUp });
  const browsing = !task && !inBacklog;
  const played = useMemo(() => playedLine(repertoires[side], path, habits), [repertoires, side, path, habits]);
  const scan = useGaps(repertoires, task === 'gap' || inBacklog);

  // Ouvert d'un point « Opening mistake » de Home, ou donné par le Backlog : l'erreur reste à côté de la position où elle a été jouée.
  const askedMistake = task || inBacklog ? null : params.get('game');
  const { analysed, loaded } = useAnalysedGames();
  const readMistakes = askedMistake !== null || inBacklog;
  const mistakes = useMemo(() => (readMistakes ? lostGames(analysed).filter(({ reason }) => reason === 'opening') : []), [analysed, readMistakes]);
  const { addressed, mark } = useAddressed();
  const openMistakes = useMemo(() => mistakes.filter(({ game }) => !(game.key in addressed)), [mistakes, addressed]);

  const weakToDo = useMemo(() => priorities.slice(0, toDo), [priorities, toDo]);
  const backlog = useBacklog({ active: inBacklog, replayed, mistakes, addressed, read: loaded, weak: weakToDo, scan, maps, walk, toTop });
  const point = backlog.current;
  const pointSteps = useMemo(() => (point?.kind === 'settle' ? [point.step] : []), [point]);
  const mistakeKey = point?.kind === 'mistake' ? point.lost.game.key : askedMistake;
  const lost = mistakes.find(({ game }) => game.key === mistakeKey);

  // Un coup sain, rejoué souvent, est une habitude à ajouter, pas un oubli à retrouver.
  const sought = pointSteps.find(({ verdict }) => verdict?.judgement !== null);
  const check = useCheckSession({ ...replayed, steps: inBacklog ? pointSteps : steps, asked: sought, active: task === 'check', maps, walk, day: replay.day, show, pin, build, toTop });
  const { session, current } = check;
  // Les nouvelles parties, celles du dernier jour joué comme sur Home : leurs erreurs décisives suivent les ouvertures.
  const dayKeys = useMemo(() => (replay.index ? replayed.lived.filter(({ game }) => game.playedAt === replay.day).map(({ key }) => key) : []), [replayed.lived, replay.index, replay.day]);
  const errors = useErrorSession(task === 'check' && check.over, dayKeys);
  const errorStep = task === 'check' && check.over ? errors.current : undefined;
  const weak = useWeakTask({ active: task === 'weak', priorities, toDo, asked, walk, setParams, toTop });
  const gapTask = useGapTask({ active: task === 'gap', scan, asked, walk, setParams, toTop });
  const { opponents } = useExplorerLevel();
  const stepsHere = useMemo(() => (inBacklog ? pointSteps : steps).filter((step) => step.side === side && step.games[0].check.position === node.position), [inBacklog, pointSteps, steps, side, node]);
  // Le coup à retrouver ne vaut que sur la position de l'étape : ailleurs, on parcourt l'arbre comme d'habitude.
  const recall = (current && stepsHere.includes(current)) || (inBacklog && stepsHere.length) ? check.recall : undefined;
  const asking = recall?.asking ?? false;
  useTreeKeyboard(walk, !building && !asking);
  const nextDay = useDayAnnouncements({ ...replayed, toast, show, close, pin });
  const reset =
    replay.reset &&
    (() => {
      replay.reset!();
      forgetIgnored();
      forgetAdditions();
      build(null);
    });
  const { stoppedActions, onRemove } = useRemovals({ ...replayed, walk, maps, today: replay.today, show, toTop });

  // Dans le Backlog, une position ne montre que son point.
  const shownPoint = backlog.onIt ? point : undefined;
  const weakPoint = shownPoint?.kind === 'weak' ? shownPoint.priority : undefined;
  const priority = inBacklog ? weakPoint : weak.onLine ? weak.priority : node.priority !== undefined ? priorities[node.priority - 1] : undefined;
  const priorityRank = weakPoint ? priorities.indexOf(weakPoint) + 1 : weak.onLine ? weak.rank : node.priority;
  const perSide = { w: steps.filter((step) => step.side === 'w').length, b: steps.filter((step) => step.side === 'b').length };

  const mistakeLine = lost?.game.moves.slice(0, lost.turn.ply);
  const toWork = openMistakes.filter(({ game }) => game.key !== mistakeKey);
  const openMistake = (next: LostGame) => {
    const line = next.game.moves.slice(0, next.turn.ply);
    setParams({ side: next.game.side, line: line.join(' '), game: next.game.key }, { replace: true });
    walk.open(next.game.side, line);
    toTop();
  };
  const mistake: ShownMistake | undefined = lost && mistakeLine && side === lost.game.side
    ? {
        lost,
        here: path.join(' ') === mistakeLine.join(' '),
        onBack: () => {
          walk.open(lost.game.side, mistakeLine);
          toTop();
        },
        gameHref: previewHref(lost, pathOf('home')),
        homeHref: pathOf('home'),
        planned: repertoireMovesAt(repertoires[side], replayLine(mistakeLine).fens[mistakeLine.length]).find((move) => move.san !== lost.game.moves[lost.turn.ply])?.san,
        done: lost.game.key in addressed,
        onDone: (done) => {
          mark(lost.game.key, done);
          // Le Backlog passe aussitôt au point suivant : l'annulation reste à portée.
          if (inBacklog) show({ text: 'Done', undo: () => mark(lost.game.key, !done) });
        },
        onPrepare: inBacklog ? () => build({ origin: originAt(side, node.path, path) }) : undefined,
        next: toWork.length ? { left: toWork.length, onClick: () => openMistake(toWork[0]) } : undefined,
      }
    : undefined;

  /** Ajoute des coups au répertoire : ceux d'une construction (`from`), ou la ligne jouée sur l'échiquier. */
  const accept = (to: Side, moves: AddedMove[], lines: (readonly string[])[], from?: Pick<Building, 'stepKey' | 'worked'>) => {
    const addition: Addition = { side: to, addedAt: replay.day, moves };
    const workedPoint = point?.kind === 'weak' && worksOn(point.priority, to, lines) ? { side: point.side, path: point.priority.path } : undefined;
    const target = from?.worked ?? workedPoint ?? weak.workedBy(to, lines);
    const worked = target && { ...target, since: replay.day };
    if (worked) work(worked);
    if (worked && task === 'weak') weak.setPrepared({ moves: moves.length, line: lines[0] ?? [] });
    const filled = task === 'gap' && gapTask.fills(to, lines);
    if (filled) gapTask.prepare(moves.length, lines[0] ?? []);
    pin(lines.map((line) => line.join(' ')));
    // Un autre coup préparé à l'erreur ou avant : elle est traitée, sa carte le dit et son point sur Home se coche.
    const settled =
      lost && mistake && !mistake.done && to === lost.game.side && addressesMistake(lost.game.moves.slice(0, lost.turn.ply + 1), replayLine(lost.game.moves.slice(0, lost.turn.ply)).fens, lost.game.side, moves);
    if (lost && settled) mark(lost.game.key, true);
    const text = `${moves.length} ${moves.length === 1 ? 'move' : 'moves'} added`;
    const step = from?.stepKey ? check.live.get(from.stepKey) : undefined;
    if (step) {
      check.settle(step, addition, text, lost && settled ? () => mark(lost.game.key, false) : undefined);
      return;
    }
    add(addition);
    build(null);
    // Une ligne qui retombe sur une position déjà dessinée y est rangée : on le dit, et la sélection y va.
    const line0 = lines[0];
    const landing = line0 && findByPosition(maps[to], positionKey(replayLine(line0).fens[line0.length]));
    const transposed = landing && landing.key !== line0.join(' ') ? landing : undefined;
    // Dans la tâche, le bilan remplace la carte : annuler y revient.
    const inTask = (worked !== undefined && task === 'weak') || filled;
    show({
      text: transposed && !inTask ? `${text} · linked to ${figurineLine(transposed.path)}` : text,
      undo: () => {
        remove(addition);
        if (worked) unwork(worked);
        if (lost && settled) mark(lost.game.key, false);
        // Retour à la carte de la faiblesse ou du trou : la ligne retirée n'a plus rien à montrer.
        if (inTask && task === 'weak') weak.goTo(weak.rank);
        if (filled) gapTask.goTo(gapTask.rank);
      },
    });
    // La ligne ajoutée se voit tout de suite, même trop fine pour l'arrivée.
    const line = transposed ? transposed.path : lines[0];
    if (line) walk.reveal(to, line);
  };
  const addPlayed = () => {
    const weakHere = browsing ? weakWorkedBy(priorities, side, node.path, path) : undefined;
    accept(side, played.moves, [path], { worked: weakHere && { side, path: weakHere.path } });
  };
  // En se promenant, rien ne s'ouvre à la place du volet : on va à la position, on y joue, on ajoute.
  const stepActions: StepActions = browsing
    ? {
        ...check.actions,
        onPrepare: (step) => {
          walk.play(step.played);
          toTop();
        },
        onBuild: (step) => {
          check.actions.onAdd(step);
          walk.play(step.played);
        },
      }
    : check.actions;

  const pane$ = building ? (
    <BuildSession
      key={`${building.origin.start.join(' ')} ${building.stepKey ?? ''} ${building.origin.keep}`}
      origin={building.origin}
      games={habits}
      repertoire={repertoires[building.origin.side]}
      onAccept={(moves, lines) => accept(building.origin.side, moves, lines, building)}
      onCancel={() => build(null)}
      onLines={showLines}
      onPath={follow}
      stacked
    />
  ) : null;
  const here = new URLSearchParams({ side, line: path.join(' ') });
  // Au retour de l'entraînement, l'erreur d'où l'on vient est encore là.
  const back = new URLSearchParams(here);
  if (mistake) back.set('game', mistake.lost.game.key);
  const paneProps = {
    side,
    path,
    trail: asking ? path : walk.trail,
    lichess: asking ? undefined : lichessAt(side, lineThrough(path, walk.trail), path.length, (current && stepsHere.includes(current) ? current : stepsHere[0])?.games[0].game),
    node,
    recent: recent[side],
    // En séance, une décision par écran : l'autre coup joué ici vient à l'écran suivant, sur le même échiquier.
    steps: current && stepsHere.includes(current) ? [current] : stepsHere,
    priority,
    actions: stepActions,
    games: habits,
    repertoire: repertoires[side],
    recall,
    mistake,
    lead: session ? ('settle' as const) : walk.lead,
    onLead: (next: Lead) => {
      walk.setLead(next);
      toTop();
    },
    onSkip: session && current && stepsHere.includes(current) ? () => check.skip(current) : undefined,
    priorityRank,
    // Dans la tâche, la barre dit déjà « 2 of 5 ».
    priorityCount: task === 'weak' || inBacklog ? undefined : priorities.length,
    onNextPriority: weak.onLine ? weak.next : undefined,
    onDonePriority: weak.onLine && weak.last ? () => void navigate(wayBack.to) : undefined,
    addable: played,
    onAddLine: addPlayed,
    onPrepareGap: () => build({ origin: originAt(side, node.path, path) }),
    stopped: !inBacklog ? stoppedActions : shownPoint?.kind === 'stopped' ? { ...stoppedActions, moves: [shownPoint.move], onNext: undefined } : undefined,
    onRemove,
    // Une tâche a son but : on n'en sort pas par l'entraînement.
    practise: task || inBacklog || !canPractiseFrom(side, path.length) ? undefined : { href: `${pathOf('practice')}?${here}`, back: `${pathOf('tree')}?${back}` },
    gap: shownPoint?.kind === 'gap' ? { reach: shownPoint.gap.reach, level: levelLabel(opponents) } : gapTask.onLine ? { rank: gapTask.rank, reach: gapTask.gap!.reach, level: levelLabel(opponents), onNext: gapTask.next } : undefined,
    onPrepareFollows: priority && !(browsing && shownLine(priority).join(' ') === path.join(' '))
      ? (line: readonly string[]) => {
          if (browsing) {
            walk.walk(line);
            toTop();
            return;
          }
          const reached = nodeAlong(root, line);
          const after = figurineMove(line[line.length - 1], line.length);
          const heading = isPlayerMove(side, line.length + 1) ? `Your moves after ${after}` : `Their replies after ${after}`;
          build({ origin: { ...originAt(side, line.slice(0, Math.min(reached.path.length, line.length)), line), heading }, worked: { side, path: priority.path } });
        }
      : undefined,
    onMove: asking ? recall!.onTry : walk.play,
    onJump: (line: readonly string[]) => {
      walk.walk(line);
      toTop();
    },
  };
  const header =
    task === 'check' ? (
      <TaskBar
        title="Check"
        progress={
          errorStep
            ? `${errors.position} of ${errors.total} · decisive error`
            : check.over
              ? 'done'
              : session && current
                ? `${check.position} of ${session.queue.length} · as ${current.side === 'w' ? 'White' : 'Black'}`
                : undefined
        }
      />
    ) : task === 'weak' ? (
      <TaskBar title="Weak opening" progress={weak.prepared ? 'done' : priorities.length ? `${weak.rank} of ${priorities.length}` : undefined} />
    ) : task === 'gap' ? (
      <TaskBar title="Gaps" progress={gapTask.prepared ? 'done' : gapTask.gap ? `${gapTask.rank} of ${scan.gaps.length}` : undefined} />
    ) : (
      <PageHeader wide replay={{ ...replay, reset, next: nextDay }} />
    );
  const done = check.over && errors.reading ? (
    <p role="status" className="mx-auto mt-6 max-w-[30rem] px-1 text-[15px]" style={{ color: COLOURS.leafSoft }}>
      Engine at work…
    </p>
  ) : check.over ? (
    <CheckSummary started={session !== null} settled={check.settled} skipped={check.skipped} returned={session?.returned ?? 0} left={steps.length} errors={errors} />
  ) : weak.prepared !== null ? (
    <PreparedSummary moves={weak.prepared.moves} line={weak.prepared.line} onNext={weak.afterPrepared} />
  ) : gapTask.prepared !== null ? (
    <GapSummary moves={gapTask.prepared.moves} line={gapTask.prepared.line} onNext={gapTask.afterPrepared} />
  ) : task === 'gap' && !gapTask.gap ? (
    <GapsLooking scan={scan} />
  ) : inBacklog && !point && !building ? (
    <BacklogEmpty looking={backlog.looking} skipped={backlog.skipped} scan={scan} onSkipped={backlog.seeSkipped} onReview={() => void navigate(pathOf('review'))} />
  ) : null;

  // Une tâche se tranche et une ligne s'ajoute dans le volet de droite : il ne se replie qu'en se promenant.
  const foldable = !task && !inBacklog && !building;
  const offWeak = task === 'weak' && weak.priority && !weak.onLine && !building && !done;
  const offGap = task === 'gap' && gapTask.gap && !gapTask.onLine && !building && !done;

  const backlogBar = point && (
    <BacklogBar
      kind={point.kind}
      left={backlog.left}
      looking={backlog.looking}
      gapsOff={scan.unavailable}
      onBack={backlog.onIt || building ? undefined : backlog.back}
      onSkip={building ? undefined : () => show({ text: 'Skipped', undo: backlog.skip(point) })}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className={`min-h-screen pb-24 lg:pb-2`} style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
        {header}
        {offWeak && <WeakWayBack rank={weak.rank} onBack={() => weak.goTo(weak.rank)} onNext={weak.next} />}
        {offGap && <WeakWayBack what="gap" rank={gapTask.rank} onBack={() => gapTask.goTo(gapTask.rank)} onNext={gapTask.next} />}
        {errorStep ? (
          <main>
            <DecisiveErrorStep
              key={errorStep.key}
              step={errorStep}
              wide={wide}
              onCause={(cause) => {
                errors.onCause(errorStep, cause);
                toTop();
                show({ text: `Cause noted: ${CAUSES.find((entry) => entry.cause === cause)!.label.toLowerCase()}`, undo: () => errors.onUndo(errorStep) });
              }}
              onSkip={() => {
                errors.onSkip(errorStep);
                toTop();
              }}
            />
          </main>
        ) : done ? (
          <main className="px-4">{done}</main>
        ) : wide ? (
          <main className="mx-auto flex max-w-[160rem] flex-col gap-4 px-8 pt-5">
            {backlogBar}
            {!task && !inBacklog && (
              <div className="flex flex-wrap items-center gap-3">
                <SideSwitch side={side} onChange={(next) => !building && walk.setSide(next)} counts={perSide} />
              </div>
            )}
            {/* L'arbre, l'échiquier, les coups : les mêmes largeurs dans le volet et en construction (./split.ts). */}
            <div className="grid grid-cols-[var(--tree)_minmax(0,1fr)] gap-5" style={paneSizes({ ...panels, moves: panels.moves || !foldable }, task !== null && !offWeak && !offGap)}>
              <TreePanel open={panels.tree} onToggle={() => arrange({ tree: !panels.tree })} onWidth={(treeWidth) => arrange({ treeWidth })}>
                <RepertoireMap
                  root={root}
                  side={side}
                  selected={building && buildPath ? buildPath.join(' ') : node.key}
                  onSelect={(key) => walk.goTo(side, key, false)}
                  focus={walk.focus}
                  locked={building !== null}
                  preview={shownPreview}
                  pinned={pinned}
                  concealed={asking ? node.key : undefined}
                />
              </TreePanel>
              <div className="min-w-0">{pane$ ?? <PositionPane {...paneProps} task={task !== null || inBacklog} open={panels.moves || !foldable} onToggle={foldable ? () => arrange({ moves: !panels.moves }) : undefined} />}</div>
            </div>
          </main>
        ) : (
          <main className="flex flex-col gap-3 px-4 pt-3">
            {backlogBar}
            {!task && !inBacklog && !building && (
              <div className="flex">
                <SideTabs side={side} onChange={walk.setSide} counts={perSide} />
              </div>
            )}
            <div className="flex min-w-0 scroll-mt-3 flex-col gap-3">
              {pane$ ?? <PhonePane {...paneProps} onSelect={(key) => { walk.goTo(side, key, false); toTop(); }} />}
            </div>
          </main>
        )}
        {!wide && !building && !done && !errorStep && (
          <BottomBar onStart={path.length ? () => walk.walk([]) : undefined} onBack={path.length ? walk.back : undefined} onForward={asking ? undefined : walk.forward} onEnd={asking ? undefined : walk.toEnd} />
        )}
        <Toast toast={toast} onClose={close} />
      </div>
    </MotionConfig>
  );
}
