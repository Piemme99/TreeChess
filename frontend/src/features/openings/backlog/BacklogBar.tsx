import type { ReactNode } from 'react';
import type { GapScan } from '../gaps/useGaps';
import { GapsLooking } from '../tree/TaskSummaries';
import { Icon, type IconName } from '../workshop/Icon';
import { TaskDone } from '../workshop/Task';
import { COLOURS, raised, REPERTOIRE, tile } from '../workshop/theme';
import type { BacklogKind } from './queue';

const KIND: Record<BacklogKind, { icon: IconName; label: string }> = {
  mistake: { icon: 'book', label: 'Opening mistake' },
  settle: { icon: 'repeat', label: 'From your games' },
  weak: { icon: 'trend', label: 'Weak opening' },
  gap: { icon: 'gap', label: 'Gap' },
  stopped: { icon: 'clock', label: 'No longer played' },
};

/** Le point en cours, ce qu'il reste par ouverture, ce que « Next » garde ; loin de sa position, de quoi y revenir. */
export function BacklogBar({ kind, openings, gapsOff, kept, chosen, onBack, onNext }: { kind: BacklogKind; /** Ce qu'il reste ; au téléphone, sur sa propre ligne. */ openings: ReactNode; /** L'explorateur ne répond pas : les trous manquent à la liste. */ gapsOff: boolean; /** Ce que le joueur a préparé : « +3 moves », ou le coup qu'il garde. */ kept?: string; chosen: boolean; onBack?: () => void; onNext: () => void }) {
  const { icon, label } = KIND[kind];
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-bold lg:flex-nowrap">
      <span className="flex min-w-0 items-center gap-2 lg:shrink-0">
        <Icon name={icon} colour={COLOURS.kumquatDeep} />
        <span className="truncate">{label}</span>
      </span>
      {onBack && (
        <button type="button" onClick={onBack} className="min-h-11 shrink-0 rounded-lg px-2 underline-offset-4 hover:underline focus-visible:outline-2">
          ← Back
        </button>
      )}
      <div className="flex min-w-0 max-lg:order-last max-lg:basis-full lg:flex-1">{openings}</div>
      {gapsOff && (
        <span className="shrink-0 text-[13px] font-semibold max-sm:sr-only" style={{ color: COLOURS.leafSoft }}>
          gaps offline
        </span>
      )}
      <span className="ml-auto lg:hidden" />
      {kept && (
        <span role="status" className="shrink-0 tabular-nums" style={{ color: REPERTOIRE }}>
          {kept}
        </span>
      )}
      {/* La même place et la même largeur, que l'on garde ou que l'on passe : on enchaîne sans viser. */}
      <button type="button" onClick={onNext} className="min-h-11 w-24 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2" style={chosen ? raised(true) : { ...tile(COLOURS.sand), color: COLOURS.leaf }}>
        {chosen ? 'Next →' : 'Skip →'}
      </button>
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
