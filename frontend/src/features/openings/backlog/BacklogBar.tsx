import type { GapScan } from '../gaps/useGaps';
import { GapsLooking } from '../tree/TaskSummaries';
import { Icon, type IconName } from '../workshop/Icon';
import { TaskDone } from '../workshop/Task';
import { COLOURS, tile } from '../workshop/theme';
import type { BacklogKind } from './queue';

const KIND: Record<BacklogKind, { icon: IconName; label: string }> = {
  mistake: { icon: 'book', label: 'Opening mistake' },
  settle: { icon: 'repeat', label: 'From your games' },
  weak: { icon: 'trend', label: 'Weak opening' },
  gap: { icon: 'gap', label: 'Gap' },
  stopped: { icon: 'clock', label: 'No longer played' },
};

/** Le point en cours, combien il en reste, et de quoi le passer ; loin de sa position, de quoi y revenir. */
export function BacklogBar({ kind, left, looking, gapsOff, onBack, onSkip }: { kind: BacklogKind; left: number; looking: boolean; /** L'explorateur ne répond pas : les trous manquent à la liste. */ gapsOff: boolean; onBack?: () => void; onSkip?: () => void }) {
  const { icon, label } = KIND[kind];
  return (
    <div className="flex min-h-11 items-center gap-3 text-[15px] font-bold">
      <span className="flex min-w-0 items-center gap-2">
        <Icon name={icon} colour={COLOURS.kumquatDeep} />
        <span className="truncate">{label}</span>
      </span>
      {onBack && (
        <button type="button" onClick={onBack} className="min-h-11 shrink-0 rounded-lg px-2 underline-offset-4 hover:underline focus-visible:outline-2">
          ← Back
        </button>
      )}
      <span className="ml-auto shrink-0 text-[14px] font-semibold tabular-nums" style={{ color: COLOURS.leafSoft }}>
        {left}
        {looking && '+'} to do{gapsOff && ' · gaps offline'}
      </span>
      {onSkip && (
        <button type="button" onClick={onSkip} className="min-h-11 shrink-0 rounded-full px-5 focus-visible:outline-2" style={{ ...tile(COLOURS.sand), color: COLOURS.leaf }}>
          Skip →
        </button>
      )}
    </div>
  );
}

/** Plus rien à montrer : la recherche continue, ou tout est fait, avec les points passés ou la révision pour suite. */
export function BacklogEmpty({ looking, skipped, scan, onSkipped, onReview }: { looking: boolean; skipped: number; scan: GapScan; onSkipped: () => void; onReview: () => void }) {
  if (looking) {
    return (
      <p role="status" className="mx-auto mt-6 max-w-[30rem] px-1 text-[15px]" style={{ color: COLOURS.leafSoft }}>
        Looking…
      </p>
    );
  }
  return (
    <>
      <TaskDone title="All done" next={skipped ? { label: `Skipped · ${skipped}`, onClick: onSkipped } : { label: 'Review', onClick: onReview }} />
      {scan.unavailable && <GapsLooking scan={scan} />}
    </>
  );
}
