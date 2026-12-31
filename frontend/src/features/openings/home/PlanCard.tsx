import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CHECKPOINT_GAMES, todayTask, type PlanItem } from '../domain/plan';
import { formatPercent } from '../flame/format';
import { COLOURS, SPRING } from '../workshop/theme';
import type { Plan } from './usePlan';

const weekLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export interface PlanCopy {
  title: string;
  why: string;
  /** La règle à appliquer en partie, pour une habitude. */
  rule?: string;
  /** Ce que le focus fait travailler : la ligne de l'ouverture, ou la séance de conversion. */
  work: { label: string; sub: string; href: string };
}

/**
 * La carte du haut de Home quand un plan court (DECISIONS.md, « Screen 2 — Home ») : le focus de la semaine, un seul bouton
 * pour le travail du jour, les engagements comptés par Kumquat, la règle en partie et le point d'étape.
 */
export function PlanCard({ plan, copy, convertToday, review, roadmap }: { plan: Plan; copy: PlanCopy; convertToday: number; review: { due: number; label: string; href: string }; roadmap: string }) {
  const task = todayTask(plan.items, convertToday, review.due);
  const today =
    task === 'convert'
      ? { label: `Today: convert ${convertToday} ${convertToday === 1 ? 'win' : 'wins'} →`, href: copy.work.href }
      : task === 'opening'
        ? { label: 'Today: work on this line →', href: copy.work.href }
        : task === 'review'
          ? { label: `Today: review ${review.label} →`, href: review.href }
          : null;
  const label: Record<PlanItem['kind'], { label: string; sub: string; href?: string }> = {
    games: { label: `Play ${plan.items[0].target} serious games`, sub: '10 minutes or more, 15+10 if you can' },
    checks: { label: 'Check each one', sub: 'name the cause of its decisive error' },
    convert: copy.work,
    opening: copy.work,
    review: { label: 'Review your repertoire', sub: 'one session', href: review.href },
  };
  const { checkpoint } = plan;
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex flex-col gap-3 rounded-3xl p-5 lg:p-6" style={{ background: COLOURS.leaf, color: COLOURS.cream }}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="flex flex-col gap-1">
            <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: COLOURS.apricot }}>
              Your plan · week of {weekLabel(plan.week)}
            </span>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] lg:text-[30px]">{copy.title}</h1>
            <span className="text-[14px] opacity-90">{copy.why}</span>
          </span>
          {today ? (
            <Link to={today.href} className="self-start rounded-full px-5 py-2.5 text-[15px] font-bold focus-visible:outline-2" style={{ background: COLOURS.kumquat, color: COLOURS.leaf }}>
              {today.label}
            </Link>
          ) : (
            <span role="status" className="text-[16px] font-bold" style={{ color: COLOURS.apricot }}>
              ✓ Done for today
            </span>
          )}
          {copy.rule && (
            <p className="hidden border-l-[3px] py-0.5 pl-2.5 text-[13px] lg:block" style={{ borderColor: COLOURS.apricot }}>
              <strong style={{ color: COLOURS.apricot }}>At the board:</strong> {copy.rule}
            </p>
          )}
        </div>
        {checkpoint && (
          <div className="hidden w-60 shrink-0 lg:block">
            <Checkpoint checkpoint={checkpoint} start={plan.plan.baseline!} />
          </div>
        )}
      </div>
      <ul className="flex flex-col rounded-2xl px-3 py-1 lg:grid lg:grid-cols-4 lg:gap-2 lg:bg-transparent lg:p-0" style={{ background: 'oklch(1 0 0 / 0.07)' }}>
        {plan.items.map((item) => (
          <Item key={item.kind} item={item} {...label[item.kind]} />
        ))}
      </ul>
      {copy.rule && (
        <p className="border-l-[3px] py-0.5 pl-2.5 text-[13px] lg:hidden" style={{ borderColor: COLOURS.apricot }}>
          <strong style={{ color: COLOURS.apricot }}>At the board:</strong> {copy.rule}
        </p>
      )}
      {checkpoint && (
        <div className="lg:hidden">
          <Checkpoint checkpoint={checkpoint} start={plan.plan.baseline!} />
        </div>
      )}
      <Link to={roadmap} className="self-start text-[14px] font-bold underline underline-offset-4 focus-visible:outline-2" style={{ color: COLOURS.apricot }}>
        Step {plan.history.done.length + 1} on your roadmap{plan.history.held.length > 0 && ` · ${plan.history.held.length} ${plan.history.held.length === 1 ? 'week' : 'weeks'} held`} →
      </Link>
    </motion.section>
  );
}

function Item({ item, label, sub, href }: { item: PlanItem; label: string; sub: string; href?: string }) {
  const done = item.done >= item.target;
  const body: ReactNode = (
    <>
      <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full text-[12px] font-extrabold lg:hidden" style={done ? { background: COLOURS.sage, color: COLOURS.leaf } : { boxShadow: 'inset 0 0 0 2px oklch(1 0 0 / 0.45)' }}>
        {done ? '✓' : ''}
      </span>
      <span className="flex min-w-0 flex-1 flex-col lg:order-2">
        <span className="text-[14px] font-semibold leading-tight">{label}</span>
        <span className="text-[12px] opacity-70">{sub}</span>
      </span>
      <span className="text-[15px] font-extrabold tabular-nums lg:order-1 lg:text-[22px]">
        {item.done}/{item.target}
      </span>
    </>
  );
  const className = 'flex items-center gap-3 border-t py-2.5 first:border-t-0 lg:h-full lg:flex-col lg:items-start lg:gap-0.5 lg:rounded-2xl lg:border-t-0 lg:px-3 lg:py-2.5';
  const style = { borderColor: 'oklch(1 0 0 / 0.1)', ...(done ? { boxShadow: `inset 0 0 0 2px ${COLOURS.sage}` } : {}) };
  return (
    <li className="lg:rounded-2xl" style={{ background: undefined }}>
      {href && !done ? (
        <Link to={href} className={`${className} focus-visible:outline-2 lg:bg-[oklch(1_0_0/0.07)]`} style={style}>
          {body}
        </Link>
      ) : (
        <span className={`${className} lg:bg-[oklch(1_0_0/0.07)]`} style={style}>
          {body}
        </span>
      )}
    </li>
  );
}

function Checkpoint({ checkpoint, start }: { checkpoint: NonNullable<Plan['checkpoint']>; start: number }) {
  return (
    <div className="flex flex-col gap-1.5 text-[13px]">
      <span>
        <strong>Checkpoint</strong> · {checkpoint.games} of {CHECKPOINT_GAMES} serious games
      </span>
      <span className="h-2 overflow-hidden rounded-full" style={{ background: 'oklch(1 0 0 / 0.18)' }}>
        <span className="block h-full rounded-full" style={{ width: `${(checkpoint.games / CHECKPOINT_GAMES) * 100}%`, background: COLOURS.apricot }} />
      </span>
      <span className="flex justify-between gap-2 opacity-80">
        <span>Goal: lose ≤ {formatPercent(checkpoint.target)} of won positions</span>
        <span className="shrink-0">start {formatPercent(start)}</span>
      </span>
      {checkpoint.games >= CHECKPOINT_GAMES && checkpoint.share === null && <span className="opacity-80">Waiting for 10 won positions in these games.</span>}
      {checkpoint.share !== null && !checkpoint.passed && <span className="opacity-80">Now {formatPercent(checkpoint.share)}: not there yet, the plan goes on.</span>}
    </div>
  );
}
