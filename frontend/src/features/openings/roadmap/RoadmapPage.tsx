import { MotionConfig, motion } from 'framer-motion';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import type { OpeningTable } from '../../../shared/utils/openings';
import { TREND_GAMES } from '../domain/convert';
import { LEVEL_2000, MIN_ANALYSED, type WeakPoint } from '../domain/habits';
import { playerRating } from '../domain/level';
import { CHECKPOINT_GAMES, focusOf } from '../domain/plan';
import { shownLine, type Priority } from '../domain/priorities';
import { milestones, wonLostCurve, type PastPlan } from '../domain/roadmap';
import { formatPercent } from '../flame/format';
import { focusName, openingName } from '../home/focusCopy';
import { useAnalysedGames, type Diagnosis } from '../home/useDiagnosis';
import type { Plan } from '../home/usePlan';
import { useTraining } from '../home/useTraining';
import { formatShortDay } from '../replay/formatDay';
import { PageHeader } from '../workshop/PageHeader';
import { cameFrom } from '../workshop/routes';
import { COLOURS, FONT_FAMILY, SPRING, tile } from '../workshop/theme';

/**
 * Le chemin du joueur (DECISIONS.md, « Screen 2c — Roadmap ») : les plans finis, l'étape en cours, les points faibles qui
 * suivent, la courbe qui dit si le travail paie, et ses chiffres.
 */
export function RoadmapPage() {
  const { pathOf, session, table, diagnosis, plan, history, workOn } = useTraining();
  const { analysed } = useAnalysedGames();
  const rating = playerRating(session.source.games);
  const next = diagnosis.weakPoints.filter((point) => !plan || focusOf(point) !== plan.plan.focus);
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pb-20" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
        <PageHeader replay={session.replay} />
        <main className="mx-auto flex max-w-[34rem] flex-col gap-4 px-4 pt-5 lg:grid lg:max-w-[100rem] lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start lg:gap-6 lg:px-8">
          <div className="flex flex-col gap-4 lg:col-start-1">
            <Road rating={rating} held={history.held.length} steps={history.done.length} />
            <ol className="flex flex-col lg:rounded-3xl lg:bg-[var(--card)] lg:px-6 lg:pt-6 lg:pb-1" style={{ '--card': COLOURS.paper } as CSSProperties}>
              {history.done.map((past) => <DoneStep key={`${past.focus} ${past.since}`} past={past} table={table} />)}
              {plan ? (
                <NowStep plan={plan} table={table} home={pathOf('home')} />
              ) : (
                <Step marker="now" title="No weak point proven yet" sub="Play serious games: the first plan starts as soon as one shows." />
              )}
              {next.map((point, index) => (
                <NextStep key={focusOf(point)} point={point} table={table} href={workOn} back={pathOf('roadmap')} last={index === next.length - 1} />
              ))}
            </ol>
          </div>
          <div className="flex flex-col gap-4 lg:col-start-2">
            <Curve points={wonLostCurve(analysed)} goal={plan?.checkpoint?.target} />
            <Numbers diagnosis={diagnosis} />
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}

/** L'en-tête : le classement du moment et les paliers jusqu'à 2000, les semaines tenues. */
function Road({ rating, held, steps }: { rating: number; held: number; steps: number }) {
  const ahead = milestones(rating);
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex flex-col gap-3 rounded-3xl p-5 lg:p-6" style={{ background: COLOURS.leaf, color: COLOURS.cream }}>
      <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: COLOURS.apricot }}>
        Your roadmap
      </span>
      <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] lg:text-[30px]">{ahead.length ? 'The road to 2000' : 'Past 2000'}</h1>
      <span className="text-[14px] opacity-90">
        About {rating}, your recent games
        {held > 0 && ` · ${held} ${held === 1 ? 'week' : 'weeks'} held`}
        {steps > 0 && ` · ${steps} ${steps === 1 ? 'step' : 'steps'} done`}
      </span>
      {ahead.length > 0 && (
        <ol className="flex flex-wrap items-center gap-1.5" aria-label="Milestones">
          <li className="rounded-full px-3 py-1 text-[13px] font-bold" style={{ background: COLOURS.kumquat, color: COLOURS.leaf }}>
            {rating}
          </li>
          {ahead.map((step) => (
            <li key={step} className="flex items-center gap-1.5 text-[13px] font-bold">
              <span aria-hidden="true" className="opacity-60">
                →
              </span>
              <span className="rounded-full px-3 py-1" style={{ background: 'oklch(1 0 0 / 0.1)' }}>
                {step}
              </span>
            </li>
          ))}
        </ol>
      )}
    </motion.section>
  );
}

type Marker = 'passed' | 'missed' | 'now' | 'next';

const MARKER: Record<Marker, { icon: string; bg: string; fg: string }> = {
  passed: { icon: '✓', bg: COLOURS.sage, fg: COLOURS.leaf },
  missed: { icon: '·', bg: COLOURS.sand, fg: COLOURS.leafSoft },
  now: { icon: '●', bg: COLOURS.kumquat, fg: COLOURS.leaf },
  next: { icon: '', bg: COLOURS.paper, fg: COLOURS.leafSoft },
};

/** Une étape de la route : son repère sur le trait, son titre, ce qu'elle a donné ou donnera ; sur PC, son bouton à droite. */
function Step({ marker, title, sub, last = false, action, children }: { marker: Marker; title: string; sub: string; last?: boolean; action?: ReactNode; children?: ReactNode }) {
  const { icon, bg, fg } = MARKER[marker];
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3">
      <span className="flex flex-col items-center">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-extrabold" style={{ background: bg, color: fg, border: marker === 'next' ? `2px solid ${COLOURS.sand}` : undefined }}>
          {icon}
        </span>
        {!last && <span aria-hidden="true" className="w-0.5 flex-1" style={{ background: COLOURS.sand }} />}
      </span>
      <span className={`flex min-w-0 flex-col gap-1 pb-5 lg:flex-row lg:items-start lg:gap-6`}>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="pt-1 text-[16px] font-bold leading-tight">{title}</span>
          <span className="text-[13px]" style={{ color: COLOURS.leafSoft }}>
            {sub}
          </span>
          {children}
        </span>
        {action}
      </span>
    </li>
  );
}

function DoneStep({ past, table }: { past: PastPlan; table: OpeningTable | null }) {
  const figures = past.baseline !== undefined && past.end !== undefined ? ` · lost ${formatPercent(past.baseline)} → ${formatPercent(past.end)}` : '';
  // Une ouverture n'a pas de point d'étape : son plan s'arrête quand sa ligne, travaillée, n'est plus faible.
  const opening = past.focus !== 'won-lost';
  const verdict = opening ? 'line worked' : past.passed ? 'checkpoint passed' : 'moved on';
  return <Step marker={opening || past.passed ? 'passed' : 'missed'} title={focusName(past.focus, table)} sub={`${formatShortDay(past.since)} – ${formatShortDay(past.until)} · ${verdict}${figures}`} />;
}

function NowStep({ plan, table, home }: { plan: Plan; table: OpeningTable | null; home: string }) {
  const { checkpoint } = plan;
  const sub = checkpoint
    ? `Now · since ${formatShortDay(plan.plan.since)} · goal: lose ≤ ${formatPercent(checkpoint.target)} of won positions, start ${formatPercent(plan.plan.baseline!)}`
    : `Now · since ${formatShortDay(plan.plan.since)} · until the line is worked`;
  return (
    <Step
      marker="now"
      title={focusName(plan.plan.focus, table)}
      sub={sub}
      action={
        <Link to={home} className="shrink-0 self-start pt-1 text-[14px] font-bold underline underline-offset-4 focus-visible:outline-2">
          This week's plan →
        </Link>
      }
    >
      {checkpoint && (
        <span className="flex flex-col gap-1 pt-1 text-[13px]">
          <span>
            <strong>Checkpoint</strong> · {checkpoint.games} of {CHECKPOINT_GAMES} serious games
          </span>
          <span className="h-2 overflow-hidden rounded-full" style={{ background: COLOURS.sand }}>
            <span className="block h-full rounded-full" style={{ width: `${(checkpoint.games / CHECKPOINT_GAMES) * 100}%`, background: COLOURS.kumquat }} />
          </span>
        </span>
      )}
    </Step>
  );
}

function NextStep({ point, table, href, back, last }: { point: WeakPoint; table: OpeningTable | null; href: (priority: Priority) => string; back: string; last: boolean }) {
  const gain = `≈ ${point.per100.toFixed(1)} points per 100 games`;
  if (point.kind === 'habit') {
    return <Step marker="next" last={last} title="Convert your won positions" sub={`Then · lost ${formatPercent(point.habit.player)}, opponents ${formatPercent(point.habit.opponents)} · ${gain}`} />;
  }
  const { priority } = point;
  const name = `${openingName(table, shownLine(priority))} as ${priority.side === 'w' ? 'White' : 'Black'}`;
  return (
    <Step
      marker="next"
      last={last}
      title={name}
      sub={`Then · ${formatPercent(priority.score)} over ${priority.games} games, ${formatPercent(priority.average)} on average · ${gain}`}
      action={
        <Link to={href(priority)} state={cameFrom(back, 'Back to Roadmap')} aria-label={`Work on it now: ${name}`} className="shrink-0 self-start py-1 text-[14px] font-bold underline underline-offset-4 focus-visible:outline-2">
          Work on it now
        </Link>
      }
    />
  );
}

/** La courbe : la part des positions gagnées perdues, 25 parties sérieuses par point, avec le niveau 2000 et l'objectif. */
function Curve({ points, goal }: { points: readonly { until: string; share: number }[]; goal?: number }) {
  const width = 320;
  const height = 150;
  const pad = { left: 34, right: 10, top: 12, bottom: 22 };
  const top = Math.max(0.3, ...points.map((point) => point.share)) + 0.05;
  const x = (index: number) => pad.left + (points.length > 1 ? (index / (points.length - 1)) * (width - pad.left - pad.right) : (width - pad.left - pad.right) / 2);
  const y = (share: number) => pad.top + (1 - share / top) * (height - pad.top - pad.bottom);
  // Des graduations rondes : 0, 20 %, 40 %…
  const ticks = Array.from({ length: Math.floor(top / 0.2) + 1 }, (_, index) => index * 0.2);
  const line = (share: number, colour: string, label: string) => (
    <g>
      <line x1={pad.left} x2={width - pad.right} y1={y(share)} y2={y(share)} stroke={colour} strokeWidth={1.5} strokeDasharray="4 4" />
      <text x={width - pad.right} y={y(share) - 4} textAnchor="end" fontSize={10} fill={COLOURS.leafSoft}>
        {label}
      </text>
    </g>
  );
  return (
    <section className="flex flex-col gap-2 rounded-2xl p-4" style={tile(COLOURS.paper)}>
      <h2 className="flex flex-wrap items-baseline gap-x-2 text-[17px] font-extrabold">
        <span>Won positions lost</span>
        <span className="text-[13px] font-medium" style={{ color: COLOURS.leafSoft }}>
          per 25 serious games
        </span>
      </h2>
      {points.length < 2 ? (
        <p className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
          The curve comes with 50 analysed serious games: {points.length ? 'one point so far' : 'none yet'}.
        </p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`From ${formatPercent(points[0].share)} to ${formatPercent(points[points.length - 1].share)} of won positions lost`}>
          {ticks.map((tick) => (
            <text key={tick} x={pad.left - 6} y={y(tick) + 3} textAnchor="end" fontSize={10} fill={COLOURS.leafSoft}>
              {formatPercent(tick)}
            </text>
          ))}
          <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke={COLOURS.sand} />
          {line(LEVEL_2000.wonLost, COLOURS.sage, `2000+ ${formatPercent(LEVEL_2000.wonLost)}`)}
          {goal !== undefined && goal > LEVEL_2000.wonLost + 0.02 && line(goal, COLOURS.kumquatDeep, `goal ${formatPercent(goal)}`)}
          <polyline points={points.map((point, index) => `${x(index)},${y(point.share)}`).join(' ')} fill="none" stroke={COLOURS.leaf} strokeWidth={2.5} strokeLinejoin="round" />
          {points.map((point, index) => (
            <circle key={point.until + index} cx={x(index)} cy={y(point.share)} r={index === points.length - 1 ? 4.5 : 3} fill={index === points.length - 1 ? COLOURS.kumquat : COLOURS.leaf} />
          ))}
          <text x={pad.left} y={height - 6} fontSize={10} fill={COLOURS.leafSoft}>
            {formatShortDay(points[0].until)}
          </text>
          <text x={width - pad.right} y={height - 6} textAnchor="end" fontSize={10} fill={COLOURS.leafSoft}>
            {formatShortDay(points[points.length - 1].until)}
          </text>
        </svg>
      )}
    </section>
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
        <div className="grid grid-cols-2 gap-2">
          <NumberTile
            wide
            label="Won positions lost"
            value={won && won.player.reached ? won.player.lost / won.player.reached : null}
            opponents={won && won.opponents.reached ? won.opponents.lost / won.opponents.reached : null}
            level={LEVEL_2000.wonLost}
            lowerIsBetter
            waiting={!loaded ? 'reading…' : analysed < MIN_ANALYSED ? `${analysed} of ${MIN_ANALYSED} games analysed` : 'no won position yet'}
          />
          <NumberTile label={`Won positions lost · last ${TREND_GAMES}`} value={diagnosis.recent} opponents={null} lowerIsBetter waiting="fewer than 10 won positions" />
          <NumberTile label="Clock left at move 30" value={clock.player.games ? clock.player.share : null} opponents={clock.opponents.games ? clock.opponents.share : null} waiting="no clocks in these games" />
        </div>
      )}
    </section>
  );
}

function NumberTile({ label, value, opponents, level, lowerIsBetter, wide, waiting }: { label: string; value: number | null; opponents: number | null; level?: number; lowerIsBetter?: boolean; /** Seule sur sa rangée : le chiffre principal. */ wide?: boolean; waiting: string }) {
  const worse = value !== null && opponents !== null && (lowerIsBetter ? value > opponents : value < opponents);
  return (
    <div className={`flex flex-col gap-1 rounded-2xl px-3.5 py-3 ${wide ? 'col-span-2' : ''}`} style={tile(COLOURS.paper)}>
      <span className={`${wide ? '' : 'min-h-9'} text-[13px] font-semibold leading-tight`} style={{ color: COLOURS.leafSoft }}>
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
