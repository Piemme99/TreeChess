import type { Addressed } from '../domain/addressed';
import { formatControl } from '../domain/fullGame';
import { reasonBoxes, type LostGame } from '../domain/lostGames';
import { formatShortDay } from '../replay/formatDay';
import { Icon } from '../workshop/Icon';
import { COLOURS, tile } from '../workshop/theme';
import { REASONS } from './reasons';

const nameOf = ({ game, turn }: LostGame) => [formatShortDay(game.playedAt), formatControl(game), `move ${Math.floor(turn.ply / 2) + 1}`].filter(Boolean).join(' · ');

interface BoxesProps {
  lost: readonly LostGame[];
  /** Les cases tiennent la place, sans chiffre : 0 se lirait comme un résultat. */
  loading: boolean;
  addressed: Addressed;
  shown?: LostGame;
  onShow: (lost: LostGame) => void;
}

/** La varicelle (DECISIONS.md, « Where you lose points ») : une case par raison, un point par partie non gagnée, qui l'ouvre dessous. */
export function ReasonBoxes({ lost, loading, addressed, shown, onShow }: BoxesProps) {
  const boxes = reasonBoxes(lost);
  const other = boxes.find(({ reason }) => reason === 'other')!.games;
  const dot = (one: LostGame, small = false) => (
    <Dot key={one.game.key} lost={one} small={small} done={one.game.key in addressed} shown={one === shown} onClick={() => onShow(one)} />
  );
  return (
    <div className="flex flex-col gap-2.5">
      {/* Cinq cases sans trou : la dernière prend la rangée au téléphone ; sur PC, deux puis trois. */}
      <div className="grid grid-cols-2 gap-2.5 max-lg:[&>*:last-child]:col-span-2 lg:grid-cols-6 lg:*:col-span-2 lg:[&>*:nth-child(-n+2)]:col-span-3">
        {boxes
          .filter(({ reason }) => reason !== 'other')
          .map(({ reason, games }) => (
            <section key={reason} className="flex flex-col gap-3 rounded-2xl p-3.5" style={tile(COLOURS.paper)}>
              <h3 title={REASONS[reason].detail} className="flex flex-wrap items-center gap-2 text-[15px] font-extrabold leading-tight">
                {REASONS[reason].icon && <Icon name={REASONS[reason].icon} colour={COLOURS.leafSoft} />}
                {/* Au téléphone, deux cases par rangée : le titre prend sa ligne sous le picto et le nombre. */}
                <span className="max-sm:order-last max-sm:basis-full">{REASONS[reason].title}</span>
                <span className="ml-auto min-h-[1em] text-[22px] leading-none tabular-nums">{loading ? '' : games.length}</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {games.map((one) => dot(one))}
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
            {other.map((one) => dot(one, true))}
          </span>
        </section>
      )}
      <p className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px]" style={{ color: COLOURS.leafSoft }}>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS.terracotta }} /> was winning
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full" style={{ background: COLOURS.apricot }} /> was not
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="font-extrabold" style={{ color: COLOURS.leaf }}>
            ✓
          </span>
          done
        </span>
        <span>1 dot = 1 game</span>
      </p>
    </div>
  );
}

/** Un point : plein tant que la partie reste à traiter, un cercle coché ensuite. */
function Dot({ lost, small, done, shown, onClick }: { lost: LostGame; small: boolean; done: boolean; shown: boolean; onClick: () => void }) {
  const colour = lost.wasWon ? COLOURS.terracotta : COLOURS.apricot;
  const name = `${nameOf(lost)}${done ? ' · done' : ''}`;
  return (
    <button type="button" onClick={onClick} title={name} aria-label={name} aria-pressed={shown} className="grid size-6 place-items-center rounded-full transition-transform hover:scale-110 focus-visible:outline-2">
      <span
        aria-hidden="true"
        className={`grid place-items-center rounded-full font-extrabold leading-none ${small ? 'size-3.5 text-[9px]' : 'size-6 text-[13px]'}`}
        style={{
          background: done ? 'transparent' : colour,
          border: done ? `2px solid ${colour}` : undefined,
          color: COLOURS.leaf,
          boxShadow: shown ? `0 0 0 2px ${COLOURS.paper}, 0 0 0 4px ${COLOURS.leaf}` : undefined,
        }}
      >
        {done && '✓'}
      </span>
    </button>
  );
}
