import { MotionConfig, motion } from 'framer-motion';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { OpeningTable } from '../../../shared/utils/openings';
import type { CheckedGame } from '../checks/checkedGame';
import { formatPercent } from '../flame/format';
import { JUDGEMENT_MARK } from '../domain/judgement';
import { figurineLine, figurineMove } from '../domain/notation';
import type { PlayedGame, Side } from '../domain/playedGame';
import { shownLine, type Priority } from '../domain/priorities';
import { adherence, isThrough, type Adherence } from '../domain/worked';
import { useGaps } from '../gaps/useGaps';
import { formatShortDay } from '../replay/formatDay';
import type { WorkedLine } from '../replay/useWorkedLines';
import { sessionPositions } from '../domain/review';
import type { SessionStep } from '../session/steps';
import { PageHeader } from '../workshop/PageHeader';
import { COLOURS, FONT_FAMILY, raised, REPERTOIRE, SPRING, tile, ZOOM } from '../workshop/theme';
import { Toast } from '../workshop/Toast';
import { useToast } from '../workshop/useToast';
import { dayTally, openingOutcome, preparedPart, type OpeningOutcome } from './dayGames';
import type { ErrorStep } from '../checks/errorSteps';
import { useOpenErrors } from '../checks/useErrorSession';
import { checkLabel, homeFocus, newGamesWait } from './hero';
import { convertToday } from '../domain/convert';
import { PlanCard } from './PlanCard';
import { focusFigures, openingName, planCopy } from './focusCopy';
import { useTraining } from './useTraining';
import { DemoBanner } from './DemoBanner';
import { ImportScreen, LoadFailedScreen, SignInScreen } from './ImportScreen';
import { SourceProvider } from '../source/SourceContext';
import { useGameSource } from '../source/useGameSource';
import { PageSkeleton } from '../workshop/PageSkeleton';


/** Ce qui attend le joueur (docs/flow/target.html) : une carte en avant, la plus urgente, les autres tâches en lignes. */
export function HomePage() {
  const { state, syncing, synced, syncError, startImport, reload, tryDemo, leaveDemo } = useGameSource();
  if (state.kind === 'loading') return <PageSkeleton />;
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pb-20" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
        {state.kind === 'signed-out' && <SignInScreen onDemo={tryDemo} />}
        {state.kind === 'to-import' && <ImportScreen username={state.username} state={state.state} onImport={startImport} />}
        {state.kind === 'failed' && <LoadFailedScreen onRetry={reload} />}
        {state.kind === 'ready' && (
          <SourceProvider source={state.source}>
            <Home onForget={leaveDemo} syncing={syncing} synced={synced} syncError={syncError} />
          </SourceProvider>
        )}
      </div>
    </MotionConfig>
  );
}

function Home({ onForget, syncing, synced, syncError }: { onForget: () => void; syncing: boolean; synced: number; syncError?: string }) {
  const { pathOf, session: replayed, review, workedLines, table, toWork, treated, diagnosis, today, plan, forgetPlan, workOn } = useTraining();
  const { replay, lived, repertoires, stopped, steps, deviations, judging, forgetIgnored, forgetAdditions } = replayed;
  const { worked, clear: forgetWorked } = workedLines;
  const gaps = useGaps(repertoires);
  const { toast, close } = useToast();
  // Gardé ici : les portes changent de colonne quand une nouvelle partie arrive, la liste ouverte le reste.
  const [workedOpen, setWorkedOpen] = useState(false);

  const reset = replay.reset && (() => {
    replay.reset!();
    forgetIgnored();
    forgetAdditions();
    forgetWorked();
    review.forget();
    forgetPlan();
    onForget();
  });

  const tree = pathOf('tree');
  const checkHref = `${tree}?task=check`;
  const dayGames = useMemo(() => (replay.index ? lived.filter(({ game }) => game.playedAt === replay.day) : []), [lived, replay.index, replay.day]);
  const stepIn = (list: readonly SessionStep[]) => (checked: CheckedGame) => list.find((step) => step.games.some((game) => game.id === checked.id));
  const stepOf = stepIn(steps);
  const deviationOf = stepIn(deviations);
  const openToday = dayGames.filter(stepOf).length;
  const dayKeys = useMemo(() => dayGames.map(({ key }) => key), [dayGames]);
  const { steps: errors, reading } = useOpenErrors(dayKeys);
  const errorOf = (checked: CheckedGame) => errors.find((step) => step.key === checked.key);
  const waiting = steps.length;
  const due = review.due.w + review.due.b;
  const session = sessionPositions(due);
  const positions = `${session} ${session === 1 ? 'position' : 'positions'}`;
  const repertoireKnown = `${formatPercent(review.known)} of your repertoire known`;
  const workedOf = (priority: { side: Side; path: readonly string[] }) => worked.find((line) => line.side === priority.side && line.path.join(' ') === priority.path.join(' '));

  const focus = homeFocus({ weakPoints: diagnosis.weakPoints.length, linesDue: due });
  const newGames = newGamesWait({ gamesToSettle: openToday, errorsToSee: errors.length });
  const check = !judging && (waiting > 0 || errors.length > 0) ? checkLabel({ toSettle: waiting, errors: errors.length }) : null;
  const [first] = diagnosis.weakPoints;
  const focusPoint = plan ? focusFigures(plan.plan.focus, diagnosis, [...toWork, ...treated]) : null;
  const copy = focusPoint ? planCopy(focusPoint, table, pathOf('convert'), workOn) : null;

  // Sur grand écran, les nouvelles parties tiennent la colonne de droite : les portes passent sous le plan, deux par
  // rangée. Sans nouvelle partie, elles prennent la colonne de droite. Au téléphone, l'ordre est le même.
  const doors = (
    <ul className={`flex flex-col gap-2 ${newGames ? 'xl:grid xl:grid-cols-2 xl:items-start xl:[&>li:last-child:nth-child(odd)]:col-span-2' : ''}`}>
      {!newGames && waiting > 0 && <Row label="To settle" figure={`${waiting}`} to={checkHref} />}
      {stopped.length > 0 && (
        <Row label="No longer played" figure={`${stopped.length} ${stopped.length === 1 ? 'move' : 'moves'}`} to={`${tree}?side=${stopped[0].side}&line=${encodeURIComponent(stopped[0].path.join(' '))}`} />
      )}
      {focus !== 'review' && due > 0 && <Row label="Review" figure={`${positions} · ${formatPercent(review.known)} known`} to={pathOf('review')} />}
      {treated.length > 0 && (
        <WeakOpenings open={workedOpen} onToggle={() => setWorkedOpen(!workedOpen)} label="Worked openings" summary={`${openingName(table, shownLine(treated[0]))}${treated.length > 1 ? ` +${treated.length - 1}` : ''}`} priorities={treated} table={table} href={workOn} workedOf={workedOf} lived={lived} action="Open" />
      )}
      {!gaps.unavailable && (!gaps.done || gaps.gaps.length > 0) && (
        <Row label="Gaps" figure={gaps.done ? `${gaps.gaps.length} · biggest 1 game in ${Math.max(1, Math.round(1 / gaps.gaps[0].reach))}` : 'looking…'} to={`${tree}?task=gap`} />
      )}
      <PracticeRow href={(side) => `${pathOf('practice')}?side=${side}`} />
    </ul>
  );

  return (
    <>
      <PageHeader replay={{ ...replay, reset }} />
      <main className="mx-auto flex max-w-[34rem] flex-col gap-4 px-4 pt-5 lg:grid lg:max-w-[100rem] lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start lg:gap-6 lg:px-8">
        {replayed.source.replay && <DemoBanner replay={replay} onLeave={onForget} />}
        {syncing && (
          <p role="status" className="-mb-2 px-1 text-[13px] font-semibold lg:col-span-2" style={{ color: COLOURS.leafSoft }}>
            {synced ? `Importing your games… ${synced.toLocaleString('en-GB')} so far` : 'Looking for new games…'}
          </p>
        )}
        {!syncing && syncError && (
          <p role="alert" className="-mb-2 px-1 text-[13px] font-semibold lg:col-span-2" style={{ color: COLOURS.terracotta }}>
            {syncError}
          </p>
        )}
        {/* Téléphone : on ouvre l'app juste après une partie, les nouvelles parties passent devant, en une ligne. */}
        {newGames && <NewGamesBanner games={dayGames} check={check} href={checkHref} judging={judging} reading={reading} />}

        <div className="flex flex-col gap-4 lg:col-start-1">
          {plan && copy && (
            <PlanCard
              plan={plan}
              copy={copy}
              convertToday={convertToday(diagnosis.slips, plan.convert, today).positions.length}
              review={{ due, label: positions, href: pathOf('review') }}
              roadmap={pathOf('roadmap')}
            />
          )}
          {!copy && focus === 'weak' && first.kind === 'opening' && (
            <Hero title="Weak point #1" facts="A weak opening: you score below your average on this line.">
              <PriorityList priorities={[first.priority]} table={table} href={workOn} workedOf={workedOf} lived={lived} />
            </Hero>
          )}
          {focus === 'review' && (
            <Hero title="Review" facts={`${positions}, played in lines from your repertoire. The app plays their moves; you play yours. ${repertoireKnown}.`}>
              <Action to={pathOf('review')}>Start</Action>
            </Hero>
          )}
          {focus === 'done' && (
            <Hero title="Nothing to do now" facts="No weak point proven, no review due. Play: your next games will show here.">
              <Action to={tree}>Browse your repertoire</Action>
            </Hero>
          )}
          {newGames && doors}
        </div>

        <div className="flex flex-col gap-4 lg:col-start-2">
          {newGames && (
            <div className="hidden lg:block">
              <Hero title={`${dayGames.length} new ${dayGames.length === 1 ? 'game' : 'games'}`} facts={<DayFacts games={dayGames} judging={judging} reading={reading} />}>
                {check && <Action to={checkHref}>{check}</Action>}
                <ul className="flex flex-col">
                  {dayGames.map((checked) => (
                    <GameLine key={checked.id} href={`${tree}?side=${checked.game.side}&line=${encodeURIComponent(preparedPart(checked).join(' '))}`} checked={checked} step={stepOf(checked)} error={errorOf(checked)} deviation={deviationOf(checked)} table={table} worked={worked} lived={lived} />
                  ))}
                </ul>
              </Hero>
            </div>
          )}
          {!newGames && doors}
        </div>
      </main>
      <Toast toast={toast} onClose={close} />
    </>
  );
}

function Hero({ title, facts, children }: { title: string; facts: ReactNode; children: ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex flex-col gap-3 rounded-3xl p-5" style={raised(false)}>
      <span className="flex flex-col gap-1">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em]">{title}</h1>
        <span className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
          {facts}
        </span>
      </span>
      {children}
    </motion.section>
  );
}

function Action({ to, children }: { to: string; children: string }) {
  return (
    <motion.span whileTap={{ scale: 0.97 }} transition={SPRING} className="self-start">
      <Link to={to} className="inline-block rounded-full px-5 py-2.5 text-[15px] font-bold focus-visible:outline-2" style={raised(true)}>
        {children}
      </Link>
    </motion.span>
  );
}

function Row({ label, figure, to }: { label: string; figure: string; to: string }) {
  return (
    <li>
      <Link to={to} className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[15px] focus-visible:outline-2 xl:min-h-15" style={tile(COLOURS.paper)}>
        <span className="shrink-0 font-bold">{label}</span>
        <span className="ml-auto tabular-nums" style={{ color: COLOURS.leafSoft }}>
          {figure}
        </span>
        <span aria-hidden="true">→</span>
      </Link>
    </li>
  );
}

/** Un choix, jamais la carte en avant : rien n'attend le joueur ici. */
function PracticeRow({ href }: { href: (side: Side) => string }) {
  return (
    <li className="flex min-h-12 items-center gap-3 rounded-2xl py-2 pl-4 pr-2 text-[15px] xl:min-h-15" style={tile(COLOURS.paper)}>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold">Practice</span>
        <span className="text-[13px]" style={{ color: COLOURS.leafSoft }}>
          against the moves of your level
        </span>
      </span>
      <span className="ml-auto flex shrink-0 gap-1.5">
        {(['w', 'b'] as const).map((side) => (
          <Link key={side} to={href(side)} aria-label={`Practise as ${side === 'w' ? 'White' : 'Black'}`} className="rounded-full px-3.5 py-2 text-[14px] font-bold focus-visible:outline-2" style={tile(COLOURS.sand)}>
            {side === 'w' ? 'White' : 'Black'}
          </Link>
        ))}
      </span>
    </li>
  );
}

function PriorityList({ priorities, table, href, workedOf, lived, action = 'Work on it' }: {
  priorities: readonly Priority[];
  table: OpeningTable | null;
  href: (line: Priority) => string;
  workedOf: (line: Priority) => WorkedLine | undefined;
  lived: readonly CheckedGame[];
  action?: string;
}) {
  const heaviest = Math.max(...priorities.map((priority) => priority.pointsToGain), 1);
  return (
    <ol className="flex flex-col">
      {priorities.map((priority, index) => {
        const line = workedOf(priority);
        return (
          <li key={`${priority.side} ${priority.path.join(' ')}`} className="flex flex-col gap-1.5 py-3" style={{ borderTop: index ? `1px solid ${COLOURS.sand}` : undefined }}>
            <span className="flex items-baseline gap-2">
              <span className="text-[16px] font-bold leading-tight">{openingName(table, shownLine(priority))}</span>
              <span className="ml-auto whitespace-nowrap text-[13px] font-semibold" style={{ color: COLOURS.terracotta }}>
                {formatPercent(priority.score)}
              </span>
            </span>
            <span className="text-[13px]" style={{ color: COLOURS.leafSoft }}>
              {priority.side === 'w' ? 'White' : 'Black'} · {figurineLine(shownLine(priority))} · {priority.games} games · avg {formatPercent(priority.average)}
            </span>
            <span className="h-1.5 overflow-hidden rounded-full" style={{ background: COLOURS.sand }}>
              <motion.span className="block h-full rounded-full" style={{ background: COLOURS.terracotta }} initial={{ width: 0 }} animate={{ width: `${(priority.pointsToGain / heaviest) * 100}%` }} transition={ZOOM} />
            </span>
            <span className="flex items-center gap-3">
              {line && <WorkedTag line={line} adherence={adherence(lived, line)} />}
              <Link to={href(priority)} className="ml-auto rounded-full px-4 py-2 text-[14px] font-bold focus-visible:outline-2" style={tile(COLOURS.sand)}>
                {action}
              </Link>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function WorkedTag({ line, adherence: { followed, games } }: { line: WorkedLine; adherence: Adherence }) {
  return (
    <span className="text-[13px] font-semibold" style={{ color: REPERTOIRE }}>
      Worked {formatShortDay(line.last ?? line.since)}
      {games ? ` · prep followed ${followed} of ${games}` : ' · no game since'}
    </span>
  );
}

function WeakOpenings({ label, summary, open, onToggle, ...props }: Parameters<typeof PriorityList>[0] & { label: string; summary: string; open: boolean; onToggle: () => void }) {
  return (
    <li className="flex flex-col rounded-2xl" style={tile(COLOURS.paper)}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-12 items-center gap-3 px-4 text-left text-[15px] focus-visible:outline-2 xl:min-h-15">
        <span className="shrink-0 font-bold">{label}</span>
        <span className="ml-auto min-w-0 truncate" style={{ color: COLOURS.leafSoft }}>
          {open ? `${props.priorities.length}` : summary}
        </span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="px-4 pb-1">
          <PriorityList {...props} />
        </div>
      )}
    </li>
  );
}

const RESULT: Record<PlayedGame['score'], { label: string; bg: string; fg: string }> = {
  1: { label: 'Won', bg: REPERTOIRE, fg: 'white' },
  0.5: { label: 'Draw', bg: COLOURS.sand, fg: COLOURS.leaf },
  0: { label: 'Lost', bg: COLOURS.terracotta, fg: 'white' },
};

const OUTCOME: Record<OpeningOutcome, { icon: string; colour: string }> = {
  followed: { icon: '✓', colour: REPERTOIRE },
  'opponent-left': { icon: '✓', colour: REPERTOIRE },
  'player-left': { icon: '✗', colour: COLOURS.terracotta },
  'no-prep': { icon: '–', colour: COLOURS.leafSoft },
};

function DayFacts({ games, judging, reading }: { games: readonly CheckedGame[]; judging: boolean; reading: boolean }) {
  const { won, drawn, lost, prepFollowed } = dayTally(games);
  const results = [won && `${won} won`, drawn && `${drawn} drawn`, lost && `${lost} lost`].filter(Boolean).join(', ');
  return (
    <>
      {results} · prep followed in {prepFollowed} of {games.length}
      {/* Le bouton ne compte que les erreurs déjà trouvées : le Check attendra les autres avant son bilan. */}
      {(judging || reading) && <span className="block">{judging ? 'The engine is judging your moves…' : 'The engine is reading your games for their decisive error…'}</span>}
    </>
  );
}

function GameLine({ href, checked, step, error, deviation, table, worked, lived }: { href: string; checked: CheckedGame; step?: SessionStep; error?: ErrorStep; deviation?: SessionStep; table: OpeningTable | null; worked: readonly WorkedLine[]; lived: readonly CheckedGame[] }) {
  const { game, check } = checked;
  const reached = check.kind === 'followed' ? check.plies : check.ply + 1;
  const name = openingName(table, game.moves.slice(0, Math.max(reached, 2)));
  const line = worked.find((candidate) => candidate.side === game.side && game.playedAt > candidate.since && isThrough(game, candidate.path));
  const outcome = openingOutcome(check);
  const judgement = deviation?.verdict?.judgement;
  const mark = check.kind === 'left' && judgement ? JUDGEMENT_MARK[judgement] : '';
  const played = check.kind === 'followed' ? '' : figurineMove(check.played, check.ply + 1);
  const [label, detail] =
    check.kind === 'followed'
      ? check.plies ? ['Prep followed', ` to move ${Math.ceil(check.plies / 2)}`] : ['No prep here', '']
      : check.kind === 'left'
        ? ['You left your prep', `: ${played}${mark}, not ${figurineMove(check.planned[0], check.ply + 1)}`]
        : outcome === 'no-prep'
          ? ['No prep', ` for ${played}${step ? ', no answer yet' : ''}`]
          : ['Prep followed', ` until ${played}${step ? ', no answer yet' : ''}`];
  const result = RESULT[game.score];
  const { icon, colour } = OUTCOME[outcome];
  return (
    <li className="group relative flex items-start gap-2.5 py-3" style={{ borderTop: `1px solid ${COLOURS.sand}` }}>
      <span aria-hidden="true" className="w-4 shrink-0 text-center text-[16px] font-extrabold leading-snug" style={{ color: colour }}>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {/* Toute la ligne ouvre l'arbre là où la partie a quitté la préparation. */}
        <Link to={href} className="self-start rounded text-[15px] font-bold leading-snug underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:outline-2">
          {name}
        </Link>
        <span className="text-[14px] leading-snug">
          <span className="font-semibold" style={{ color: colour }}>{label}</span>
          {detail}
        </span>
        {(step || (check.kind === 'left' && !deviation)) && (
          <span className="mt-0.5 flex text-[13px]" style={{ color: COLOURS.leafSoft }}>
            {step ? (
              <span className="rounded-full px-2 py-px text-[12px] font-bold" style={{ background: COLOURS.terracotta, color: 'white' }}>
                To settle
              </span>
            ) : (
              'Back in your review'
            )}
          </span>
        )}
        {error && (
          <span className="mt-0.5 flex">
            <span className="rounded-full px-2 py-px text-[12px] font-bold" style={{ boxShadow: `inset 0 0 0 1.5px ${COLOURS.terracotta}`, color: COLOURS.terracotta }}>
              Decisive error · move {Math.ceil((error.error.ply + 1) / 2)}
            </span>
          </span>
        )}
        {line && <WorkedTag line={line} adherence={adherence(lived, line)} />}
      </span>
      <span className="mt-0.5 flex w-12 shrink-0 flex-col items-center gap-1 text-[12px]">
        <span className="w-full rounded-full py-0.5 text-center font-bold" style={{ background: result.bg, color: result.fg }}>
          {result.label}
        </span>
        <span style={{ color: COLOURS.leafSoft }}>{game.side === 'w' ? 'White' : 'Black'}</span>
      </span>
    </li>
  );
}

/** Téléphone seulement : la ligne des nouvelles parties, son bouton vers le Check ; le PC a la carte complète. */
function NewGamesBanner({ games, check, href, judging, reading }: { games: readonly CheckedGame[]; check: string | null; href: string; judging: boolean; reading: boolean }) {
  const { won, drawn, lost } = dayTally(games);
  const results = [won && `${won} won`, drawn && `${drawn} drawn`, lost && `${lost} lost`].filter(Boolean).join(', ');
  return (
    <section className="flex items-center gap-3 rounded-2xl py-2.5 pl-4 pr-2.5 lg:hidden" style={{ background: COLOURS.leaf, color: COLOURS.cream }}>
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] font-bold">
          {games.length} new {games.length === 1 ? 'game' : 'games'}
        </span>
        <span className="text-[13px] opacity-80">{judging || reading ? 'The engine is reading them…' : results}</span>
      </span>
      {check && (
        <Link to={href} className="ml-auto shrink-0 rounded-full px-4 py-2 text-[14px] font-bold focus-visible:outline-2" style={{ background: COLOURS.kumquat, color: COLOURS.leaf }}>
          {check.replace(/^Check /, 'Check · ')}
        </Link>
      )}
    </section>
  );
}
