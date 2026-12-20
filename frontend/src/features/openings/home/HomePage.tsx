import { MotionConfig, motion } from 'framer-motion';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { resolveOpening, type OpeningTable } from '../../../shared/utils/openings';
import type { CheckedGame } from '../checks/checkedGame';
import { formatPercent } from '../flame/format';
import { JUDGEMENT_MARK } from '../domain/judgement';
import { figurineLine, figurineMove } from '../domain/notation';
import type { PlayedGame, Side } from '../domain/playedGame';
import { shownLine, type Priority } from '../domain/priorities';
import { openingTrees, weakOpenings } from '../domain/weakOpenings';
import { adherence, isThrough, type Adherence } from '../domain/worked';
import { replayLine } from '../position/replay';
import { useGaps } from '../gaps/useGaps';
import { formatShortDay } from '../replay/formatDay';
import { useWorkedLines, type WorkedLine } from '../replay/useWorkedLines';
import { useReview } from '../review/useReview';
import { sessionPositions } from '../domain/review';
import type { SessionStep } from '../session/steps';
import { useReplayedSession } from '../session/useReplayedSession';
import { PageHeader } from '../workshop/PageHeader';
import { useV2Path } from '../workshop/routes';
import { COLOURS, FONT_FAMILY, raised, REPERTOIRE, SPRING, tile, ZOOM } from '../workshop/theme';
import { Toast } from '../workshop/Toast';
import { useToast } from '../workshop/useToast';
import { useWorkshopFont } from '../workshop/useWorkshopFont';
import { dayTally, openingOutcome, type OpeningOutcome } from './dayGames';
import type { ErrorStep } from '../checks/errorSteps';
import { useOpenErrors } from '../checks/useErrorSession';
import { checkLabel, homeFocus, newGamesWait } from './hero';
import { useDiagnosis, type Diagnosis } from './useDiagnosis';
import { LEVEL_2000, MIN_ANALYSED, type WeakPoint } from '../domain/habits';
import { WorkshopBoard } from '../board/WorkshopBoard';
import { lichessGameAt } from '../domain/lichessLink';
import { convertedCount, convertToday, TREND_GAMES } from '../domain/convert';
import { todayIso, useConvert } from '../convert/useConvert';
import { ImportScreen, SignInScreen } from './ImportScreen';
import { SourceProvider } from '../source/SourceContext';
import { useGameSource } from '../source/useGameSource';
import { PageSkeleton } from '../workshop/PageSkeleton';


/** Ce qui attend le joueur (docs/flow/target.html) : une carte en avant, la plus urgente, les autres tâches en lignes. */
export function HomePage() {
  useWorkshopFont();
  const { state, syncing, synced, syncError, startImport, tryDemo, leaveDemo } = useGameSource();
  if (state.kind === 'loading') return <PageSkeleton />;
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pb-20" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
        {state.kind === 'signed-out' && <SignInScreen onDemo={tryDemo} />}
        {state.kind === 'to-import' && <ImportScreen username={state.username} state={state.state} onImport={(chesscom) => void startImport(chesscom)} />}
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
  const pathOf = useV2Path();
  const { source, replay, known, recent, lived, repertoires, reviewed, stopped, steps, deviations, judging, forgetIgnored, forgetAdditions } = useReplayedSession();
  const review = useReview(source.games, reviewed, lived, replay.today, source.start);
  const { worked, clear: forgetWorked } = useWorkedLines();
  const table = useOpeningTable();
  const trees = useMemo(() => openingTrees(known, recent), [known, recent]);
  const { toWork, treated } = useMemo(() => weakOpenings(trees, worked, known), [trees, worked, known]);
  const gaps = useGaps(repertoires);
  const { toast, close } = useToast();

  const reset = replay.reset && (() => {
    replay.reset!();
    forgetIgnored();
    forgetAdditions();
    forgetWorked();
    review.forget();
    onForget();
  });

  const tree = pathOf('tree');
  const workOn = (priority: Priority) => `${tree}?task=weak&side=${priority.side}&line=${encodeURIComponent(shownLine(priority).join(' '))}`;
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

  const recentGames = recent.length;
  const diagnosis = useDiagnosis(toWork, recentGames);
  const focus = homeFocus({ weakPoints: diagnosis.weakPoints.length, linesDue: due });
  const newGames = newGamesWait({ gamesToSettle: openToday, errorsToSee: errors.length });
  const check = !judging && (waiting > 0 || errors.length > 0) ? checkLabel({ toSettle: waiting, errors: errors.length }) : null;
  const [first] = diagnosis.weakPoints;

  return (
    <>
      <PageHeader replay={{ ...replay, reset }} />
      <main className="mx-auto flex max-w-[34rem] flex-col gap-4 px-4 pt-5 lg:grid lg:max-w-[84rem] lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start lg:gap-6 lg:px-8">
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
          {focus === 'weak' && first.kind === 'habit' && <WonLostCard diagnosis={diagnosis} table={table} day={todayIso()} />}
          {focus === 'weak' && first.kind === 'opening' && (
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
          <Numbers diagnosis={diagnosis} />
        </div>

        <div className="flex flex-col gap-4 lg:col-start-2">
          {newGames && (
            <div className="hidden lg:block">
              <Hero title={`${dayGames.length} new ${dayGames.length === 1 ? 'game' : 'games'}`} facts={<DayFacts games={dayGames} judging={judging} reading={reading} />}>
                {check && <Action to={checkHref}>{check}</Action>}
                <ul className="flex flex-col">
                  {dayGames.map((checked) => (
                    <GameLine key={checked.id} checked={checked} step={stepOf(checked)} error={errorOf(checked)} deviation={deviationOf(checked)} table={table} worked={worked} lived={lived} />
                  ))}
                </ul>
              </Hero>
            </div>
          )}
          <ul className="flex flex-col gap-2">
            {!newGames && waiting > 0 && <Row label="To settle" figure={`${waiting}`} to={checkHref} />}
            {stopped.length > 0 && (
              <Row label="No longer played" figure={`${stopped.length} ${stopped.length === 1 ? 'move' : 'moves'}`} to={`${tree}?side=${stopped[0].side}&line=${encodeURIComponent(stopped[0].path.join(' '))}`} />
            )}
            {focus !== 'review' && due > 0 && <Row label="Review" figure={`${positions} · ${formatPercent(review.known)} known`} to={pathOf('review')} />}
            {treated.length > 0 && (
              <WeakOpenings label="Worked openings" summary={`${openingName(table, shownLine(treated[0]))}${treated.length > 1 ? ` +${treated.length - 1}` : ''}`} priorities={treated} table={table} href={workOn} workedOf={workedOf} lived={lived} action="Open" />
            )}
            {!gaps.unavailable && (!gaps.done || gaps.gaps.length > 0) && (
              <Row label="Gaps" figure={gaps.done ? `${gaps.gaps.length} · biggest 1 game in ${Math.max(1, Math.round(1 / gaps.gaps[0].reach))}` : 'looking…'} to={`${tree}?task=gap`} />
            )}
            <PracticeRow href={(side) => `${pathOf('practice')}?side=${side}`} />
          </ul>
          {diagnosis.weakPoints.length > 0 && <WeakPoints points={diagnosis.weakPoints} table={table} href={workOn} />}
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
      <Link to={to} className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[15px] focus-visible:outline-2" style={tile(COLOURS.paper)}>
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
    <li className="flex min-h-12 items-center gap-3 rounded-2xl py-2 pl-4 pr-2 text-[15px]" style={tile(COLOURS.paper)}>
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

// Le nom d'une ouverture se lit sur ses premiers coups ; rejouer toute la partie n'en dirait pas plus.
const OPENING_PLIES = 24;
const openingName = (table: OpeningTable | null, path: readonly string[]) => (table ? resolveOpening(replayLine(path).fens, table)?.name : undefined) ?? 'Unnamed line';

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
      Worked {formatShortDay(line.since)}
      {games ? ` · prep followed ${followed} of ${games}` : ' · no game since'}
    </span>
  );
}

function WeakOpenings({ label, summary, ...props }: Parameters<typeof PriorityList>[0] & { label: string; summary: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col rounded-2xl" style={tile(COLOURS.paper)}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 items-center gap-3 px-4 text-left text-[15px] focus-visible:outline-2">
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

function GameLine({ checked, step, error, deviation, table, worked, lived }: { checked: CheckedGame; step?: SessionStep; error?: ErrorStep; deviation?: SessionStep; table: OpeningTable | null; worked: readonly WorkedLine[]; lived: readonly CheckedGame[] }) {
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
    <li className="flex items-start gap-2.5 py-3" style={{ borderTop: `1px solid ${COLOURS.sand}` }}>
      <span aria-hidden="true" className="w-4 shrink-0 text-center text-[16px] font-extrabold leading-snug" style={{ color: colour }}>
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold leading-snug">{name}</span>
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

function CompareBars({ rows, light }: { rows: readonly { label: string; value: number; you?: boolean }[]; light?: boolean }) {
  const top = Math.max(...rows.map((row) => row.value), 0.01);
  return (
    <span className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <span key={row.label} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-[13px]">
          <span className={row.you ? 'font-bold' : undefined}>{row.label}</span>
          <span className="h-2 overflow-hidden rounded-full" style={{ background: light ? COLOURS.sand : 'oklch(1 0 0 / 0.15)' }}>
            <motion.span className="block h-full rounded-full" style={{ background: row.you ? COLOURS.kumquat : light ? COLOURS.leafSoft : 'oklch(1 0 0 / 0.45)' }} initial={{ width: 0 }} animate={{ width: `${(row.value / top) * 100}%` }} transition={ZOOM} />
          </span>
          <span className="text-right font-bold tabular-nums">{formatPercent(row.value)}</span>
        </span>
      ))}
    </span>
  );
}

/** Le point faible n°1 quand c'est une habitude : les positions gagnées perdues, et une à rejouer. */
function WonLostCard({ diagnosis, table, day }: { diagnosis: Diagnosis; table: OpeningTable | null; day: string }) {
  const pathOf = useV2Path();
  const { slips } = diagnosis;
  const { state } = useConvert(day);
  const today = useMemo(() => convertToday(slips, state, day), [slips, state, day]);
  const converted = convertedCount(slips, state);
  const [first] = diagnosis.weakPoints;
  if (first?.kind !== 'habit') return null;
  const { habit } = first;
  const replay = diagnosis.wonLost;
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex gap-6 rounded-3xl p-5 lg:p-6" style={{ background: COLOURS.leaf, color: COLOURS.cream }}>
      <span className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="flex flex-col gap-1">
          <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: COLOURS.apricot }}>
            Weak point #1
          </span>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] lg:text-[30px]">Converting won positions</h1>
          <span className="text-[14px] opacity-90">
            You held a won position (+3) in {habit.reached} of your last {diagnosis.analysed} serious games, and lost {formatPercent(habit.player)} of them.
          </span>
        </span>
        <CompareBars
          rows={[
            { label: 'You', value: habit.player, you: true },
            { label: 'Your opponents', value: habit.opponents },
            { label: '2000+', value: LEVEL_2000.wonLost },
          ]}
        />
        <span className="hidden text-[13px] opacity-75 lg:block">
          Your opponents are players of your level, in the same games. Once winning, slow down: before each move, list their checks, captures and threats, and trade pieces.
        </span>
        <span className="text-[13px] opacity-85">
          Goal: <strong>{formatPercent(LEVEL_2000.wonLost)}</strong>, the 2000 level
          {diagnosis.recent !== null && (
            <>
              {' '}
              · your last {TREND_GAMES} games: <strong>{formatPercent(diagnosis.recent)}</strong>
            </>
          )}
        </span>
        {slips.length > 0 && (
          <span className="flex flex-col gap-2">
            {today.positions.length ? (
              <Link to={pathOf('convert')} className="self-start rounded-full px-5 py-2.5 text-[15px] font-bold focus-visible:outline-2" style={{ background: COLOURS.kumquat, color: COLOURS.leaf }}>
                Convert {today.positions.length} {today.positions.length === 1 ? 'win' : 'wins'} →
              </Link>
            ) : (
              <span role="status" className="text-[16px] font-bold" style={{ color: COLOURS.apricot }}>
                {today.done ? '✓ Done for today' : '✓ Nothing to convert today'}
              </span>
            )}
            <span className="text-[12px] opacity-75">
              {today.positions.length ? 'Positions from your own games where you were winning: keep the win. ' : ''}
              Converted so far: {converted} of {slips.length}.
            </span>
          </span>
        )}
        {replay && (
          // Une partie d'il y a deux semaines ne revient pas toute seule : le jour, l'ouverture, le moment.
          <span className="text-[12px] opacity-75">
            Latest: your game of {formatShortDay(replay.game.playedAt)}, {openingName(table, replay.game.moves.slice(0, OPENING_PLIES))} as {replay.game.side === 'w' ? 'White' : 'Black'},
            winning on move {Math.ceil(replay.path.length / 2)}, lost.{' '}
            <a href={lichessGameAt(replay.game, replay.path.length)} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4 focus-visible:outline-2">
              Replay it on Lichess ↗
            </a>
          </span>
        )}
      </span>
      {replay && (
        <span className="hidden w-60 shrink-0 flex-col gap-2 lg:flex">
          <WorkshopBoard path={replay.path} flipped={replay.game.side === 'b'} />
        </span>
      )}
    </motion.section>
  );
}

/** Les chiffres du joueur face à ses adversaires dans les mêmes parties ; le PC ajoute le niveau 2000. */
function Numbers({ diagnosis }: { diagnosis: Diagnosis }) {
  const { serious, analysed, analysing, loaded, won, clock } = diagnosis;
  // La démo n'a pas de parties entières : rien à dire.
  if (!serious) return null;
  const reading = analysing && analysed < serious ? ` · ${analysed} analysed` : '';
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex flex-wrap items-baseline gap-x-2 px-1 text-[17px] font-extrabold">
        <span className="shrink-0">Your numbers</span>
        <span className="text-[13px] font-medium" style={{ color: COLOURS.leafSoft }}>
          last {serious} serious games{reading}
        </span>
      </h2>
      {!clock ? (
        <p className="px-1 text-[14px]" style={{ color: COLOURS.leafSoft }}>
          Your numbers come with {MIN_ANALYSED} serious games (10 minutes or more): {serious} so far.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <NumberTile
            label="Won positions lost"
            value={won && won.player.reached ? won.player.lost / won.player.reached : null}
            opponents={won && won.opponents.reached ? won.opponents.lost / won.opponents.reached : null}
            level={LEVEL_2000.wonLost}
            lowerIsBetter
            waiting={!loaded ? 'reading…' : analysed < MIN_ANALYSED ? `${analysed} of ${MIN_ANALYSED} games analysed` : 'no won position yet'}
          />
          <NumberTile label="Clock left at move 30" value={clock.player.games ? clock.player.share : null} opponents={clock.opponents.games ? clock.opponents.share : null} waiting="no clocks in these games" />
        </div>
      )}
    </section>
  );
}

function NumberTile({ label, value, opponents, level, lowerIsBetter, waiting }: { label: string; value: number | null; opponents: number | null; level?: number; lowerIsBetter?: boolean; waiting: string }) {
  const worse = value !== null && opponents !== null && (lowerIsBetter ? value > opponents : value < opponents);
  return (
    <div className="flex flex-col gap-1 rounded-2xl px-3.5 py-3" style={tile(COLOURS.paper)}>
      <span className="min-h-9 text-[13px] font-semibold leading-tight" style={{ color: COLOURS.leafSoft }}>
        {label}
      </span>
      {value === null ? (
        <span className="text-[13px]" style={{ color: COLOURS.leafSoft }}>
          {waiting}
        </span>
      ) : (
        <>
          <span className="text-[26px] font-extrabold leading-none tracking-[-0.02em] tabular-nums" style={{ color: worse ? COLOURS.terracotta : undefined }}>
            {formatPercent(value)}
          </span>
          {opponents !== null && (
            <span className="text-[12px]" style={{ color: COLOURS.leafSoft }}>
              opponents {formatPercent(opponents)}
              {level !== undefined && <span className="hidden lg:inline"> · 2000+ {formatPercent(level)}</span>}
            </span>
          )}
        </>
      )}
    </div>
  );
}

const HABIT_NAME: Record<Extract<WeakPoint, { kind: 'habit' }>['habit']['kind'], string> = { 'won-lost': 'Converting won positions' };

/** Tous les points faibles, rangés par points à gagner : une ligne qui s'ouvre sur téléphone, la liste sur PC. */
function WeakPoints({ points, table, href }: { points: readonly WeakPoint[]; table: OpeningTable | null; href: (priority: Priority) => string }) {
  const [open, setOpen] = useState(false);
  const heaviest = Math.max(...points.map((point) => point.per100));
  return (
    <section className="flex flex-col rounded-2xl" style={tile(COLOURS.paper)}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 items-center gap-3 px-4 text-left text-[15px] focus-visible:outline-2 lg:hidden">
        <span className="font-bold">Where your points go</span>
        <span className="ml-auto" style={{ color: COLOURS.leafSoft }}>
          {points.length} weak {points.length === 1 ? 'point' : 'points'}
        </span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      <h2 className="hidden px-4 pt-3.5 text-[17px] font-extrabold lg:block">Where your points go</h2>
      <ol className={`${open ? 'flex' : 'hidden'} flex-col px-4 pb-2 lg:flex`}>
        {points.map((point, index) => {
          const [name, detail] =
            point.kind === 'habit'
              ? [HABIT_NAME[point.habit.kind], `lost ${formatPercent(point.habit.player)} · opponents ${formatPercent(point.habit.opponents)}`]
              : [openingName(table, shownLine(point.priority)), `${point.priority.side === 'w' ? 'White' : 'Black'} · ${point.priority.games} games · ${formatPercent(point.priority.score)} (avg ${formatPercent(point.priority.average)})`];
          return (
            <li key={point.kind === 'habit' ? point.habit.kind : `${point.priority.side} ${point.priority.path.join(' ')}`} className="flex flex-col gap-1 py-2.5" style={{ borderTop: index ? `1px solid ${COLOURS.sand}` : undefined }}>
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 text-[14px] font-bold leading-tight">{name}</span>
                {point.kind === 'opening' && (
                  <Link to={href(point.priority)} className="ml-auto shrink-0 text-[13px] font-bold underline-offset-2 hover:underline">
                    Work on it
                  </Link>
                )}
              </span>
              <span className="text-[12px]" style={{ color: COLOURS.leafSoft }}>
                {detail}
              </span>
              <span className="h-1.5 overflow-hidden rounded-full" style={{ background: COLOURS.sand }}>
                <span className="block h-full rounded-full" style={{ background: COLOURS.terracotta, width: `${(point.per100 / heaviest) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
