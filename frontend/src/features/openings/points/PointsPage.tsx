import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowBoard } from '../board/ArrowBoard';
import { uciToSan } from '../domain/diagnosis';
import { formatControl } from '../domain/fullGame';
import { chancesOf } from '../domain/habits';
import { lichessGameAt } from '../domain/lichessLink';
import { reasonBoxes, type LostGame } from '../domain/lostGames';
import { figurineMove } from '../domain/notation';
import { formatPercent } from '../flame/format';
import { replayLine } from '../position/replay';
import { formatDay } from '../replay/formatDay';
import { useReplayedSession } from '../session/useReplayedSession';
import { LichessLink } from '../workshop/LichessLink';
import { PageHeader } from '../workshop/PageHeader';
import { COLOURS, ENGINE, FONT_FAMILY, raised } from '../workshop/theme';
import { useWide } from '../workshop/useWide';
import { ReasonBoxes } from './ReasonBoxes';
import { REASONS } from './reasons';
import { useLostGames } from './useLostGames';

/** Où le joueur perd ses points (DECISIONS.md, « Points lost ») : la varicelle, et la partie du point choisi (`?game=`). */
export function PointsPage() {
  const { replay, source } = useReplayedSession();
  const { loaded, failed, serious, analysed, notWon, lost } = useLostGames();
  const chosen = useSearchParams()[0].get('game');
  const picked = lost.find(({ game }) => game.key === chosen);
  // Sans point choisi, la dernière partie de la case la plus pleine ; gardée ensuite, même si les analyses changent les cases.
  const [first, setFirst] = useState<string | null>(null);
  const initial = reasonBoxes(lost).find(({ games }) => games.length)?.games.at(-1);
  if (first === null && initial) setFirst(initial.game.key);
  const shown = picked ?? lost.find(({ game }) => game.key === first) ?? initial;
  const spared = notWon - lost.length;

  return (
    <div className="min-h-screen pb-20" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
      <PageHeader replay={replay} />
      <main className="mx-auto flex max-w-[34rem] flex-col gap-5 px-4 pt-5 md:max-w-[100rem] lg:px-8">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em]">Where you lose points</h1>
          <p role="status" className="text-[15px]" style={{ color: COLOURS.leafSoft }}>
            {!loaded
              ? 'Reading your games…'
              : source.replay
                ? 'The sample player has no whole games to read: import yours to see where you lose points.'
                : failed
                  ? 'Your games could not be read. Reload the page to try again.'
                  : !serious
                    ? 'Play serious games (10 minutes or more): the ones you do not win will show here.'
                    : [
                        analysed < serious ? `${analysed} of your last ${serious} serious games read so far` : `Your last ${serious} serious games`,
                        `${notWon} not won`,
                        spared > 0 && `${spared} ${spared === 1 ? 'draw' : 'draws'} left out: you were never better`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
          </p>
        </div>
        {lost.length > 0 && <ReasonBoxes lost={lost} shown={shown} />}
        {shown && <Turn key={shown.game.key} lost={shown} picked={shown === picked} />}
      </main>
    </div>
  );
}

/** La partie au moment où elle a basculé, et la courbe de ses chances : de quoi juger si le moment est le bon. */
function Turn({ lost: { game, positions, turn, reason }, picked }: { lost: LostGame; picked: boolean }) {
  const wide = useWide();
  const section = useRef<HTMLElement>(null);
  // Au téléphone, l'échiquier est sous les cases : le point choisi l'amène à l'écran.
  useEffect(() => {
    if (picked && !wide) section.current?.scrollIntoView({ block: 'start' });
  }, [picked, wide]);
  const path = game.moves.slice(0, turn.ply);
  const played = game.moves[turn.ply];
  const best = uciToSan(replayLine(path).fens.at(-1)!, positions[turn.ply].best);
  const ply = turn.ply + 1;
  const control = formatControl(game);
  return (
    <section ref={section} className="grid gap-5 lg:grid-cols-[minmax(0,min(calc(100dvh_-_8rem),40rem))_minmax(0,36rem)] lg:gap-8">
      <ArrowBoard
        path={path}
        flipped={game.side === 'b'}
        arrows={[{ san: played, share: 1, kind: 'costly' }, ...(best && best !== played ? [{ san: best, share: 1, kind: 'engine' as const }] : [])]}
      />
      <div className="flex flex-col gap-4 self-start rounded-2xl p-5" style={raised(false)}>
        <div className="flex flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2 text-[16px] font-bold">
            {formatDay(game.playedAt)}
            {control && (
              <span className="rounded-full px-2.5 py-0.5 text-[14px] tabular-nums" style={{ background: COLOURS.sand }}>
                {control}
              </span>
            )}
          </p>
          <p className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
            You were {game.side === 'w' ? 'White' : 'Black'} · {game.score === 0 ? 'lost' : 'drawn'}
          </p>
        </div>
        <h2 className="text-[22px] font-extrabold leading-tight">{REASONS[reason].title}</h2>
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
        <LichessLink href={lichessGameAt(game, turn.ply)} />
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
