import { Link } from 'react-router';
import { formatControl } from '../domain/fullGame';
import { reasonBoxes, type LostGame } from '../domain/lostGames';
import { formatShortDay } from '../replay/formatDay';
import { COLOURS, tile } from '../workshop/theme';
import { useV2Path } from '../workshop/routes';
import { REASONS } from './reasons';

const nameOf = ({ game, turn }: LostGame) => [formatShortDay(game.playedAt), formatControl(game), `move ${Math.floor(turn.ply / 2) + 1}`].filter(Boolean).join(' · ');

/**
 * La varicelle (DECISIONS.md, « Points lost ») : une case par raison, un point par partie non gagnée, qui ouvre la partie où
 * elle a basculé. `shown` : la partie ouverte. `compact` : sur Home, sans l'explication des cases.
 */
export function ReasonBoxes({ lost, shown, compact = false }: { lost: readonly LostGame[]; shown?: LostGame; compact?: boolean }) {
  const page = useV2Path()('points');
  return (
    <div className="flex flex-col gap-2.5">
      <div className={`grid grid-cols-2 gap-2.5 md:grid-cols-3 ${compact ? '' : 'xl:grid-cols-6'}`}>
        {reasonBoxes(lost).map(({ reason, games }) => (
          <section key={reason} className="flex flex-col gap-3 rounded-2xl p-3.5" style={tile(reason === 'other' ? COLOURS.sand : COLOURS.paper)}>
            <div>
              <h3 className="flex items-baseline justify-between gap-2 text-[15px] font-extrabold leading-tight">
                {REASONS[reason].title}
                <span className="text-[22px] leading-none tabular-nums">{games.length}</span>
              </h3>
              {!compact && (
                <p className="mt-1 text-[13px] leading-snug" style={{ color: COLOURS.leafSoft }}>
                  {REASONS[reason].text}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {games.map((one) => (
                <Link
                  key={one.game.key}
                  to={`${page}?game=${encodeURIComponent(one.game.key)}`}
                  replace={!compact}
                  title={nameOf(one)}
                  aria-label={nameOf(one)}
                  aria-current={one === shown || undefined}
                  className={`${compact ? 'size-5' : 'size-7'} rounded-full transition-transform hover:scale-110 focus-visible:outline-2`}
                  style={{ background: one.wasWon ? COLOURS.terracotta : COLOURS.apricot, boxShadow: one === shown ? `0 0 0 2px ${COLOURS.paper}, 0 0 0 5px ${COLOURS.leaf}` : undefined }}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px]" style={{ color: COLOURS.leafSoft }}>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS.terracotta }} /> you had a winning position
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS.apricot }} /> you did not
        </span>
        <span>One dot is one game: open it to see where it turned.</span>
      </p>
    </div>
  );
}
