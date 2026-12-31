import { formatDay } from '../replay/formatDay';
import type { ReplayDay } from '../replay/useReplayDay';
import { lichessSignInUrl } from '../services/explorer';
import { COLOURS, tile } from '../workshop/theme';

/** La démo dit qu'elle en est une : passer à ses propres parties, faire arriver les suivantes, ou en sortir. */
export function DemoBanner({ replay, onLeave }: { replay: ReplayDay; onLeave: () => void }) {
  const button = 'rounded-full px-4 py-2 text-[14px] font-bold focus-visible:outline-2';
  return (
    <section aria-label="Sample player" className="flex flex-col gap-2.5 rounded-2xl px-4 py-3 text-[14px] lg:col-span-2 lg:flex-row lg:items-center lg:gap-4" style={{ background: COLOURS.paper, boxShadow: `inset 0 0 0 1.5px ${COLOURS.apricot}` }}>
      <p className="leading-snug lg:flex-1">
        <strong>You are trying a sample player's games.</strong> {' '}
        {replay.index
          ? `${formatDay(replay.day)}: ${replay.gamesThatDay} new ${replay.gamesThatDay === 1 ? 'game' : 'games'}.`
          : 'Go to their next day to see new games arrive.'}
      </p>
      <span className="flex flex-wrap items-center gap-2">
        <a href={lichessSignInUrl()} className={button} style={{ background: COLOURS.leaf, color: COLOURS.cream }}>
          Use my games
        </a>
        {replay.next && (
          <button type="button" onClick={replay.next} className={button} style={tile(COLOURS.sand)}>
            Next day →
          </button>
        )}
        <button type="button" onClick={onLeave} className="px-2 py-2 text-[14px] font-semibold underline underline-offset-4 focus-visible:outline-2" style={{ color: COLOURS.leafSoft }}>
          Leave
        </button>
      </span>
    </section>
  );
}
