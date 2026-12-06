import { motion } from 'framer-motion';
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowBoard } from '../board/ArrowBoard';
import { PlayableBoard } from '../board/PlayableBoard';
import { uciToSan } from '../domain/diagnosis';
import { figurineMove } from '../domain/notation';
import { formatShortDay } from '../replay/formatDay';
import { COLOURS, ENGINE, SPRING, tile } from '../workshop/theme';
import { CAUSES, errorPositions, lichessUrl, type Cause, type ErrorStep } from './errorSteps';

const percent = (chances: number) => `${Math.round(chances * 100)}%`;

/** Centisecondes en « 4:12 », ou « 1:04:12 » au-delà d'une heure. */
function clock(centiseconds: number): string {
  const seconds = Math.round(centiseconds / 100);
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/**
 * L'erreur décisive d'une partie, dans le Check : le joueur cherche d'abord le bon coup moteur éteint, puis voit le coup
 * du moteur et ce que l'adversaire pouvait faire, et nomme la cause d'un mot.
 */
export function DecisiveErrorStep({ step, wide, onCause, onSkip }: { step: ErrorStep; wide: boolean; onCause: (cause: Cause) => void; onSkip: () => void }) {
  const { game, error } = step;
  const [tried, setTried] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const path = useMemo(() => game.moves.slice(0, error.ply), [game.moves, error.ply]);
  const { before, after } = useMemo(() => errorPositions(step), [step]);
  const best = uciToSan(before, error.best);
  const threat = uciToSan(after, error.threat);
  const ply = error.ply + 1;
  const flipped = game.side === 'b';
  const found = tried !== null && tried === best;
  const tryMove = (san: string) => {
    setTried(san);
    setRevealed(true);
  };

  const board = revealed ? (
    <ArrowBoard
      path={path}
      flipped={flipped}
      arrows={[
        { san: error.played, share: 1, kind: 'costly' },
        ...(best && best !== error.played ? [{ san: best, share: 1, kind: 'engine' as const }] : []),
      ]}
    />
  ) : (
    <PlayableBoard path={path} flipped={flipped} onMove={tryMove} />
  );

  const card = (
    <section aria-label="Decisive error" className="flex flex-col gap-3 rounded-2xl px-4 py-3.5 text-[14px]" style={{ background: COLOURS.paper, boxShadow: `inset 0 0 0 1.5px ${COLOURS.terracotta}` }}>
      <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: COLOURS.terracotta }}>
        Decisive error · {game.score === 0 ? 'lost' : 'drawn'} as {game.side === 'w' ? 'White' : 'Black'} · {formatShortDay(game.playedAt)}
      </span>
      <p className="text-[15px] leading-snug">
        Move {Math.ceil(ply / 2)}
        {error.clockBefore !== undefined && (
          <>
            {' '}
            · you had <strong>{clock(error.clockBefore)}</strong>
            {error.timeTaken !== undefined && (
              <>
                , you took <strong>{clock(error.timeTaken)}</strong>
              </>
            )}
          </>
        )}
      </p>
      {!revealed ? (
        <>
          <p className="text-[15px] leading-snug">
            <strong>Find a better move.</strong> This move cost you the game: play what you would play now on the board.
          </p>
          <span className="flex flex-wrap items-center justify-between gap-x-3">
            <span className="w-40">
              <Action onClick={() => setRevealed(true)}>Show me</Action>
            </span>
            <Skip onSkip={onSkip} />
          </span>
        </>
      ) : (
        <>
          {tried !== null && (
            <p role="status" className="text-[15px] font-semibold leading-snug" style={{ color: found ? ENGINE : COLOURS.terracotta }}>
              {found
                ? `✓ ${figurineMove(tried, ply)}: the engine's move.`
                : tried === error.played
                  ? `${figurineMove(tried, ply)} again: the move you played.`
                  : best
                    ? `${figurineMove(tried, ply)} is not the engine's move.`
                    : `You tried ${figurineMove(tried, ply)}.`}
            </p>
          )}
          <p className="text-[15px] leading-snug">
            You played <strong style={{ color: COLOURS.terracotta }}>{figurineMove(error.played, ply)}</strong>: your winning chances went from {percent(error.before)} to{' '}
            {percent(error.after)}.
            {best && best !== error.played && (
              <>
                {' '}
                The engine plays <strong style={{ color: ENGINE }}>{figurineMove(best, ply)}</strong>.
              </>
            )}
            {threat && (
              <>
                {' '}
                After your move, they had <strong>{figurineMove(threat, ply + 1)}</strong>.
              </>
            )}
          </p>
          <div className="flex flex-col gap-2 border-t pt-3" style={{ borderColor: COLOURS.sand }}>
            <p className="text-[15px] font-bold">Why did it happen?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CAUSES.map(({ cause, label }) => (
                <Action key={cause} onClick={() => onCause(cause)}>
                  {label}
                </Action>
              ))}
            </div>
            <span className="flex flex-wrap items-center justify-between gap-x-3">
              <a href={lichessUrl(step)} target="_blank" rel="noreferrer" className="rounded-lg py-1.5 text-[13px] font-semibold underline underline-offset-4 focus-visible:outline-2" style={{ color: COLOURS.leaf }}>
                Play it out on Lichess ↗
              </a>
              <Skip onSkip={onSkip} />
            </span>
          </div>
        </>
      )}
    </section>
  );

  return wide ? (
    <div className="mx-auto grid max-w-[64rem] grid-cols-[minmax(0,34rem)_minmax(0,26rem)] items-start gap-6 px-8 pt-5">
      {board}
      {card}
    </div>
  ) : (
    <div className="flex flex-col gap-3 px-4 pt-3">
      <div className="-mx-2">{board}</div>
      {card}
    </div>
  );
}

function Action({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.98 }}
      transition={SPRING}
      className="w-full rounded-xl px-3 py-2.5 text-[15px] font-bold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ ...tile(COLOURS.sand), color: COLOURS.leaf }}
    >
      {children}
    </motion.button>
  );
}

function Skip({ onSkip }: { onSkip: () => void }) {
  return (
    <button type="button" onClick={onSkip} className="rounded-lg px-2 py-1.5 text-[13px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2" style={{ color: COLOURS.leafSoft }}>
      Skip for now
    </button>
  );
}
