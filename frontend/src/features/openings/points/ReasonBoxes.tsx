import { Link } from 'react-router';
import { formatControl } from '../domain/fullGame';
import { reasonBoxes, type LostGame } from '../domain/lostGames';
import { formatShortDay } from '../replay/formatDay';
import { COLOURS, tile } from '../workshop/theme';
import { useV2Path } from '../workshop/routes';
import { lostGameHref } from './links';
import { REASONS } from './reasons';

const nameOf = ({ game, turn }: LostGame) => [formatShortDay(game.playedAt), formatControl(game), `move ${Math.floor(turn.ply / 2) + 1}`].filter(Boolean).join(' · ');

const colourOf = ({ wasWon }: LostGame) => (wasWon ? COLOURS.terracotta : COLOURS.apricot);

/** La varicelle (DECISIONS.md, « Points lost ») : une case par raison, un point par partie non gagnée, qui mène là où la travailler. */
export function ReasonBoxes({ lost, loading }: { lost: readonly LostGame[]; /** Les cases tiennent la place, sans chiffre : 0 se lirait comme un résultat. */ loading: boolean }) {
  const pathOf = useV2Path();
  const pages = { tree: pathOf('tree'), game: pathOf('points') };
  const boxes = reasonBoxes(lost);
  const other = boxes.find(({ reason }) => reason === 'other')!.games;
  return (
    <div className="flex flex-col gap-2.5">
      {/* Cinq cases sans trou : la dernière prend la rangée au téléphone ; sur PC, deux puis trois. */}
      <div className="grid grid-cols-2 gap-2.5 max-lg:[&>*:last-child]:col-span-2 lg:grid-cols-6 lg:*:col-span-2 lg:[&>*:nth-child(-n+2)]:col-span-3">
        {boxes
          .filter(({ reason }) => reason !== 'other')
          .map(({ reason, games }) => (
            <section key={reason} className="flex flex-col gap-3 rounded-2xl p-3.5" style={tile(COLOURS.paper)}>
              <div>
                <h3 className="flex items-baseline justify-between gap-2 text-[15px] font-extrabold leading-tight">
                  {REASONS[reason].title}
                  <span className="text-[22px] leading-none tabular-nums">{loading ? '' : games.length}</span>
                </h3>
                <p className="mt-1 text-[13px] leading-snug" style={{ color: COLOURS.leafSoft }}>
                  {REASONS[reason].text}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {games.map((one) => (
                  <Link
                    key={one.game.key}
                    to={lostGameHref(one, pages)}
                    title={nameOf(one)}
                    aria-label={nameOf(one)}
                    className="size-6 rounded-full transition-transform hover:scale-110 focus-visible:outline-2"
                    style={{ background: colourOf(one) }}
                  />
                ))}
              </div>
            </section>
          ))}
      </div>
      {/* Sans point faible à nommer, « Other » n'est pas une case : une ligne, pour que le compte y soit. */}
      {other.length > 0 && (
        <section aria-label={REASONS.other.title} className="flex flex-wrap items-center gap-x-2 px-1 text-[13px]" style={{ color: COLOURS.leafSoft }}>
          <span>
            {REASONS.other.title} · {other.length}
          </span>
          <span className="flex flex-wrap">
            {other.map((one) => (
              <Link key={one.game.key} to={lostGameHref(one, pages)} title={nameOf(one)} aria-label={nameOf(one)} className="grid size-6 place-items-center rounded-full focus-visible:outline-2">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: colourOf(one) }} />
              </Link>
            ))}
          </span>
        </section>
      )}
      <p className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px]" style={{ color: COLOURS.leafSoft }}>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS.terracotta }} /> you had a winning position
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS.apricot }} /> you did not
        </span>
        <span>One dot is one game: open it where it turned.</span>
      </p>
    </div>
  );
}
