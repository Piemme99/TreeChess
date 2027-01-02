import { MotionConfig } from 'framer-motion';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAnalysedGames } from '../analysis/useAnalysedGames';
import type { BoardArrow } from '../board/ArrowBoard';
import { WithEvalBar } from '../board/EvalBar';
import { PlayableBoard } from '../board/PlayableBoard';
import { CandidateTable } from '../checks/BuildPanel';
import type { Addition } from '../domain/addition';
import { levelLabel } from '../domain/level';
import { lichessAt } from '../domain/lichessLink';
import { lostGames } from '../domain/lostGames';
import { figurineMove } from '../domain/notation';
import { recentGames } from '../domain/period';
import type { Removal } from '../domain/removal';
import { repertoireMovesAt } from '../domain/repertoire';
import { weakWorkedBy } from '../domain/worked';
import { useGaps } from '../gaps/useGaps';
import { previewHref } from '../points/links';
import { useAddressed } from '../points/useAddressed';
import { MAX_ARROWS, relevantArrows, withExplored } from '../position/arrows';
import { lineThrough } from '../position/replay';
import { useWorkedLines } from '../replay/useWorkedLines';
import { useEngineBlind } from '../session/useJudgedSteps';
import { useReplayedSession } from '../session/useReplayedSession';
import { useExplorerLevel } from '../source/useExplorerLevel';
import { LineStrip } from '../tree/LineStrip';
import { startsWith } from '../tree/repertoireMap';
import { paneSizes, SPLIT_BOARD, SPLIT_ROW, SPLIT_SIDE } from '../tree/split';
import { useDayAnnouncements } from '../tree/useDayAnnouncements';
import { useExploration } from '../tree/useExploration';
import { useRepertoireMaps } from '../tree/useRepertoireMaps';
import { useTreeKeyboard } from '../tree/useTreeKeyboard';
import { useTreeWalk } from '../tree/useTreeWalk';
import { BottomBar } from '../workshop/BottomBar';
import { PageHeader } from '../workshop/PageHeader';
import { useV2Path } from '../workshop/routes';
import { storedSide } from '../workshop/storedSide';
import { COLOURS, FONT_FAMILY } from '../workshop/theme';
import { Toast } from '../workshop/Toast';
import { useToast } from '../workshop/useToast';
import { useWide } from '../workshop/useWide';
import { BacklogBar, BacklogEmpty } from './BacklogBar';
import { answeredOtherwise, choiceOn, lineTo } from './flow';
import { OpeningChips } from './OpeningChips';
import { PointFacts } from './PointFacts';
import type { BacklogItem } from './queue';
import { useBacklog } from './useBacklog';
import { useLinePlayer, useReply } from './useLinePlayer';

const SIZES = paneSizes({ tree: false, moves: true }, false);
// Un double-clic sur « Next » passerait le point suivant avant que le joueur l'ait vu.
const TOO_SOON = 400;
const NO_LINE: readonly string[] = [];

/**
 * L'onglet Backlog (DECISIONS.md, « Screen 2c ») : chaque point se joue devant le joueur jusqu'à sa position, il choisit ses coups
 * avec l'évaluation, l'adversaire répond tout seul, et « Next » garde la ligne et passe au suivant. Rien d'autre à valider.
 */
export function BacklogPage() {
  const replayed = useReplayedSession();
  const { source, replay, known, repertoires, steps, lived, ignored, add, remove, ignore, unignore, keep, unkeep, removeMove, restoreMove, forgetIgnored, forgetAdditions } = replayed;
  const { worked, work, unwork } = useWorkedLines();
  const { addressed, mark } = useAddressed();
  const { analysed, loaded } = useAnalysedGames();
  const { opponents } = useExplorerLevel();
  const pathOf = useV2Path();
  const navigate = useNavigate();
  const wide = useWide();
  const blind = useEngineBlind();
  const { toast, show, close } = useToast();
  const unpinned = useCallback(() => undefined, []);
  const nextDay = useDayAnnouncements({ ...replayed, toast, show, close, pin: unpinned });
  const reset =
    replay.reset &&
    (() => {
      replay.reset!();
      forgetIgnored();
      forgetAdditions();
    });

  const { maps, recent, priorities, toDo } = useRepertoireMaps(known, replay.day, repertoires, steps, source.start, worked);
  const weak = useMemo(() => priorities.slice(0, toDo), [priorities, toDo]);
  const mistakes = useMemo(() => lostGames(analysed).filter(({ reason }) => reason === 'opening'), [analysed]);
  const scan = useGaps(repertoires, true);

  const walk = useTreeWalk(maps, { side: storedSide(), line: NO_LINE });
  const { side, path, node, trail } = walk;
  const { playing, awaiting, start, put, play, hand } = useLinePlayer(walk);
  const toTop = () => {
    if (!wide) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openedAt = useRef(0);
  // Un point rouvert par « Undo » retrouve la ligne que le joueur y avait préparée, une fois.
  const lines = useRef(new Map<string, readonly string[]>());
  // La ligne du point est celle de son ouverture : le répertoire peut changer pendant que le joueur la regarde.
  const [aim, setAim] = useState<{ id: string; line: readonly string[] } | null>(null);
  const backlog = useBacklog({
    replayed,
    mistakes,
    addressed,
    read: loaded,
    weak,
    scan,
    maps,
    onOpen: (item) => {
      openedAt.current = Date.now();
      const line = lineTo(item, maps[item.side]);
      setAim({ id: item.id, line });
      const prepared = lines.current.get(item.id);
      lines.current.delete(item.id);
      if (prepared) put(item.side, prepared);
      else start(item.side, line);
      toTop();
    },
  });
  const point = backlog.current;
  const target = useMemo(() => (!point ? NO_LINE : aim?.id === point.id ? aim.line : lineTo(point, maps[point.side])), [point, aim, maps]);
  const habits = useMemo(() => recentGames(known, replay.day).filter((game) => game.side === side), [known, replay.day, side]);
  const choice = useMemo(() => (point && point.side === side ? choiceOn(point, target, path, repertoires[side], habits) : null), [point, target, side, path, repertoires, habits]);

  const playHere = (san: string) => {
    play(san);
    toTop();
  };
  const { position, candidates } = useExploration({ side, path, games: habits, repertoire: repertoires[side], play: playHere, enabled: point !== undefined && !playing });
  useReply(awaiting, position.fen, candidates, playHere);
  useTreeKeyboard(hand, point !== undefined);

  const planned = useMemo(() => repertoireMovesAt(repertoires[side], position.fen).map(({ san }) => san), [repertoires, side, position.fen]);
  const plannedHere = useMemo(() => new Set(planned), [planned]);
  const [pointedAt, setPointedAt] = useState<{ fen: string; san: string } | null>(null);
  const pointed = pointedAt?.fen === position.fen ? pointedAt.san : null;
  const engine = position.playerToMove ? (candidates.here?.san ?? null) : null;
  // Le coup joué en partie, là où il l'a été.
  const costly = path.join(' ') !== target.join(' ') ? undefined : point?.kind === 'mistake' ? point.lost.game.moves[point.lost.turn.ply] : point?.kind === 'settle' && point.step.kind === 'left' ? point.step.played : undefined;
  const { mine } = position;
  const arrows = useMemo(() => {
    if (playing) return [];
    const games = [...mine.values()].reduce((sum, count) => sum + count, 0);
    const shown = relevantArrows(planned.map((san) => ({ san, games: mine.get(san) ?? 0 })), games);
    const marked: BoardArrow[] = costly ? [...shown.filter(({ san }) => san !== costly).slice(0, MAX_ARROWS - 1), { san: costly, kind: 'costly', share: 0.5, emphasis: true }] : shown;
    return withExplored(marked, engine, pointed);
  }, [playing, planned, mine, costly, engine, pointed]);
  const suggestions = useMemo(() => arrows.flatMap((arrow) => ('kind' in arrow && (arrow.kind === 'repertoire' || arrow.kind === 'engine') ? [arrow.san] : [])), [arrows]);

  // Ce que le joueur préparait sur le point qu'« Undo » lui fait quitter.
  const unsaved = useRef<{ id: string; path: readonly string[] } | null>(null);
  useEffect(() => {
    unsaved.current = point && choice?.moves.length ? { id: point.id, path } : null;
  }, [point, choice, path]);

  /** Quitte le point : ce qui a été fait se défait d'un coup, et le point revient avec sa ligne. */
  const leave = (item: BacklogItem, settled: boolean, text: string, undos: (() => void)[] = []) => {
    const from = path;
    lines.current.delete(item.id);
    const unpass = backlog.pass(item, settled);
    show({
      text,
      undo: () => {
        if (unsaved.current) lines.current.set(unsaved.current.id, unsaved.current.path);
        lines.current.set(item.id, from);
        undos.forEach((undo) => undo());
        unpass();
      },
    });
  };
  const tooSoon = () => Date.now() - openedAt.current < TOO_SOON;
  const setAside = (games: readonly string[]) => {
    const keys = games.filter((key) => !ignored.has(key));
    keys.forEach(ignore);
    return () => unignore(keys);
  };
  const next = () => {
    if (!point || !choice || tooSoon()) return;
    const { line, moves, own, settles } = choice;
    const undos: (() => void)[] = [];
    if (moves.length) {
      const addition: Addition = { side, addedAt: replay.day, moves };
      add(addition);
      undos.push(() => remove(addition));
      const weakHere = point.kind === 'weak' && settles ? point.priority : weakWorkedBy(priorities, side, node.path, line);
      if (weakHere) {
        const since = { side, path: weakHere.path, since: replay.day };
        work(since);
        undos.push(() => unwork(since));
      }
    }
    if (settles && point.kind === 'mistake') {
      const { key } = point.lost.game;
      mark(key, true);
      undos.push(() => mark(key, false));
    }
    if (settles) undos.push(setAside(answeredOtherwise(point, choice, lived)));
    if (settles && point.kind === 'stopped') {
      const kept = keep(point.move, replay.today);
      undos.push(() => unkeep(kept));
    }
    const text = moves.length ? `${moves.length} ${moves.length === 1 ? 'move' : 'moves'} added` : settles ? `${figurineMove(own!.san, own!.ply + 1)} kept` : 'Skipped';
    leave(point, settles, text, undos);
  };
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('a, button, input, textarea, select, tr, [role="button"], [role="menu"]')) return;
    event.preventDefault();
    next();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const prepared = choice && !playing ? choice : null;
  const kept = prepared?.moves.length ? `+${prepared.moves.length} ${prepared.moves.length === 1 ? 'move' : 'moves'}` : prepared?.settles ? `✓ ${figurineMove(prepared.own!.san, prepared.own!.ply + 1)}` : undefined;
  const strip = (
    <LineStrip
      path={path}
      trail={trail}
      known={node.path.length}
      lichess={lichessAt(side, lineThrough(path, trail), path.length, point?.kind === 'mistake' ? point.lost.game : point?.kind === 'settle' ? point.step.games[0].game : undefined)}
      onJump={(line) => {
        hand.walk(line);
        toTop();
      }}
    />
  );
  const board = (
    <WithEvalBar evaluation={candidates.value} flipped={side === 'b'} blind={blind}>
      <PlayableBoard path={path} flipped={side === 'b'} arrows={arrows} suggestions={suggestions} onMove={playHere} />
    </WithEvalBar>
  );
  const facts = point && (
    <PointFacts
      item={point}
      recent={recent[point.side]}
      level={levelLabel(opponents)}
      gameHref={point.kind === 'mistake' ? previewHref(point.lost, pathOf('home')) : undefined}
      onRemove={() => {
        if (point.kind !== 'stopped' || tooSoon()) return;
        // Le vrai jour : les parties jouées depuis la dernière importée l'ont été avec le coup.
        const removal: Removal = { side: point.side, position: point.move.position, san: point.move.san, removedAt: replay.today };
        removeMove(removal);
        leave(point, true, `${figurineMove(point.move.san, target.length + 1)} removed`, [() => restoreMove(removal)]);
      }}
      onIgnore={() => point.kind === 'settle' && !tooSoon() && leave(point, true, 'Left unprepared', [setAside(point.step.games.map(({ key }) => key))])}
    />
  );
  const table = (
    <div className="rounded-2xl px-4 py-3" style={{ background: COLOURS.paper }}>
      <CandidateTable builder={position} candidates={candidates} onPoint={(san) => setPointedAt(san ? { fen: position.fen, san } : null)} compact planned={plannedHere} avoid={costly} />
    </div>
  );
  const bar = point && (
    <BacklogBar
      kind={point.kind}
      openings={
        <OpeningChips
          openings={backlog.openings}
          total={`${backlog.left}${backlog.looking ? '+' : ''}`}
          chosen={backlog.chosen}
          here={backlog.here}
          onChoose={(opening) => {
            // La ligne en cours attend le joueur s'il revient à ce point.
            if (unsaved.current) lines.current.set(unsaved.current.id, unsaved.current.path);
            else if (point) lines.current.delete(point.id);
            backlog.choose(opening);
          }}
        />
      }
      gapsOff={scan.unavailable}
      kept={kept}
      chosen={kept !== undefined}
      onBack={playing || (side === point.side && startsWith(path, target)) ? undefined : () => put(point.side, target)}
      onNext={next}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pb-24 lg:pb-2" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
        <PageHeader wide replay={{ ...replay, reset, next: nextDay }} />
        {!point ? (
          <main className="px-4">
            <BacklogEmpty looking={backlog.looking} skipped={backlog.skipped} scan={scan} onSkipped={backlog.seeSkipped} onReview={() => void navigate(pathOf('review'))} />
          </main>
        ) : wide ? (
          <main className="mx-auto flex max-w-[160rem] flex-col gap-4 px-8 pt-5" style={SIZES}>
            {bar}
            <section aria-label="Position" className={SPLIT_ROW}>
              <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-1 lg:max-h-[var(--pane)]">
                {strip}
                <div className={`flex min-h-0 flex-col gap-4 ${SPLIT_SIDE}`}>
                  {facts}
                  {table}
                  <p className="px-1 text-[12px]" style={{ color: COLOURS.leafSoft }}>
                    Keys: ← → move · Enter next
                  </p>
                </div>
              </div>
              <div className={`lg:col-start-1 lg:row-start-1 ${SPLIT_BOARD}`}>{board}</div>
            </section>
          </main>
        ) : (
          <main className="flex flex-col gap-3 px-4 pt-3">
            {bar}
            <div className="-mx-2">{board}</div>
            {strip}
            {facts}
            {table}
          </main>
        )}
        {!wide && point && <BottomBar onStart={path.length ? () => hand.walk([]) : undefined} onBack={path.length ? hand.back : undefined} onForward={hand.forward} onEnd={hand.toEnd} />}
        <Toast toast={toast} onClose={close} />
      </div>
    </MotionConfig>
  );
}
