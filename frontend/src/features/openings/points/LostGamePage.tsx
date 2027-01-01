import { Navigate, useLocation, useSearchParams } from 'react-router';
import { ArrowBoard } from '../board/ArrowBoard';
import { uciToSan } from '../domain/diagnosis';
import { formatControl } from '../domain/fullGame';
import { chancesOf } from '../domain/habits';
import { lichessGameAt } from '../domain/lichessLink';
import type { LostGame } from '../domain/lostGames';
import { figurineMove } from '../domain/notation';
import { formatPercent } from '../flame/format';
import { replayLine } from '../position/replay';
import { formatDay } from '../replay/formatDay';
import { LichessLink } from '../workshop/LichessLink';
import { useWayBack } from '../workshop/routes';
import { TaskBar } from '../workshop/Task';
import { BOARD_BESIDE, BOARD_CELL, TASK_MAIN } from '../workshop/taskLayout';
import { COLOURS, ENGINE, FONT_FAMILY, raised } from '../workshop/theme';
import { REASONS } from './reasons';
import { useLostGames } from './useLostGames';

/**
 * Une partie non gagnée, ouverte d'un point de Home (`?game=`), là où elle a basculé ; puis les autres de sa case,
 * dans l'ordre de ses points. Sans partie à montrer, Home.
 */
export function LostGamePage() {
  const { loaded, lost } = useLostGames();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const back = useWayBack();
  const shown = lost.find(({ game }) => game.key === params.get('game'));
  if (loaded && !shown) return <Navigate to={back.to} replace />;
  const box = shown ? lost.filter(({ reason }) => reason === shown.reason) : [];
  const rank = shown ? box.indexOf(shown) + 1 : 0;
  const next = box[rank % Math.max(1, box.length)];

  return (
    <div className="min-h-screen pb-16 lg:pb-8" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
      <TaskBar title={shown ? REASONS[shown.reason].title : 'Where you lose points'} progress={shown && `${rank} of ${box.length} games`} />
      <main className={TASK_MAIN}>
        {shown ? (
          <Turn key={shown.game.key} lost={shown} onNext={box.length > 1 ? () => setParams({ game: next.game.key }, { replace: true, state }) : undefined} />
        ) : (
          <p role="status" className="px-1 pt-4 text-[15px]" style={{ color: COLOURS.leafSoft }}>
            Reading your games…
          </p>
        )}
      </main>
    </div>
  );
}

/** La partie au moment où elle a basculé, et la courbe de ses chances : de quoi juger si le moment est le bon. */
function Turn({ lost: { game, positions, turn }, onNext }: { lost: LostGame; onNext?: () => void }) {
  const path = game.moves.slice(0, turn.ply);
  const played = game.moves[turn.ply];
  const best = uciToSan(replayLine(path).fens.at(-1)!, positions[turn.ply].best);
  const ply = turn.ply + 1;
  const control = formatControl(game);
  return (
    <section className={BOARD_BESIDE}>
      <div className={`-mx-2 lg:mx-0 ${BOARD_CELL}`}>
        <ArrowBoard
          path={path}
          flipped={game.side === 'b'}
          arrows={[{ san: played, share: 1, kind: 'costly' }, ...(best && best !== played ? [{ san: best, share: 1, kind: 'engine' as const }] : [])]}
        />
      </div>
      <div className="flex flex-col gap-4 rounded-2xl p-5 lg:col-start-2 lg:self-start" style={raised(false)}>
        <div className="flex flex-col gap-1">
          <h1 className="flex flex-wrap items-center gap-2 text-[18px] font-bold">
            {formatDay(game.playedAt)}
            {control && (
              <span className="rounded-full px-2.5 py-0.5 text-[14px] tabular-nums" style={{ background: COLOURS.sand }}>
                {control}
              </span>
            )}
          </h1>
          <p className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
            You were {game.side === 'w' ? 'White' : 'Black'} · {game.score === 0 ? 'lost' : 'drawn'}
          </p>
        </div>
        <p className="text-[16px] leading-snug">
          {turn.stillHeld ? (
            <>
              Your position still held (<strong>{formatPercent(turn.after)}</strong>) when the game ended, after <strong>{figurineMove(played, ply)}</strong>.
            </>
          ) : (
            <>
              You played <strong style={{ color: COLOURS.terracotta }}>{figurineMove(played, ply)}</strong>: your chances went from <strong>{formatPercent(turn.before)}</strong> to{' '}
              <strong>{formatPercent(turn.after)}</strong>, and never came back.
            </>
          )}
          {best && best !== played && (
            <>
              {' '}
              The engine plays <strong style={{ color: ENGINE }}>{figurineMove(best, ply)}</strong>.
            </>
          )}
        </p>
        <Chances chances={positions.map((position) => chancesOf(position, game.side))} at={turn.ply} />
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <LichessLink href={lichessGameAt(game, turn.ply)} />
          {onNext && (
            <button type="button" onClick={onNext} className="rounded-full px-5 py-2.5 text-[15px] font-bold focus-visible:outline-2" style={raised(true)}>
              Next game
            </button>
          )}
        </span>
      </div>
    </section>
  );
}

function Chances({ chances, at }: { chances: readonly number[]; at: number }) {
  const x = (index: number) => (index / (chances.length - 1)) * 400;
  const y = (share: number) => 4 + (1 - share) * 112;
  return (
    <figure className="flex flex-col gap-1">
      <svg viewBox="0 0 400 120" className="w-full" role="img" aria-label="Your winning chances through the game">
        <rect width="400" height="120" rx="8" fill={COLOURS.cream} />
        <line x1="0" x2="400" y1={y(0.5)} y2={y(0.5)} stroke={COLOURS.sand} strokeWidth="1.5" />
        <line x1={x(at)} x2={x(at)} y1="0" y2="120" stroke={COLOURS.terracotta} strokeWidth="1.5" strokeDasharray="4 3" />
        <polyline points={chances.map((share, index) => `${x(index)},${y(share)}`).join(' ')} fill="none" stroke={COLOURS.leaf} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx={x(at)} cy={y(chances[at])} r="5" fill={COLOURS.terracotta} />
      </svg>
      <figcaption className="text-[13px]" style={{ color: COLOURS.leafSoft }}>
        Your winning chances, move by move. The dashed line is where it turned.
      </figcaption>
    </figure>
  );
}
