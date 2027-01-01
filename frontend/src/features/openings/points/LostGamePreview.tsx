import { useEffect, useEffectEvent, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowBoard } from '../board/ArrowBoard';
import { formatControl } from '../domain/fullGame';
import { chancesOf } from '../domain/habits';
import { lichessGameAt } from '../domain/lichessLink';
import type { LostGame } from '../domain/lostGames';
import { figurineMove } from '../domain/notation';
import { formatPercent } from '../flame/format';
import { formatDay } from '../replay/formatDay';
import { LichessLink } from '../workshop/LichessLink';
import { useV2Path } from '../workshop/routes';
import { COLOURS, ENGINE, raised } from '../workshop/theme';
import { arrowsAt, betterMove, threat } from './browse';
import { DoneButton } from './DoneButton';
import { mistakeHref } from './links';
import { REASONS } from './reasons';

interface PreviewProps {
  lost: LostGame;
  done: boolean;
  onDone: (done: boolean) => void;
  onClose: () => void;
}

/** La partie d'un point, sous les cases : où elle a basculé, la courbe de ses chances, et l'outil pour la travailler s'il existe. */
export function LostGamePreview({ lost, done, onDone, onClose }: PreviewProps) {
  const { game, positions, turn, reason } = lost;
  const tree = useV2Path()('tree');
  const section = useRef<HTMLElement>(null);
  // Le point touché peut être loin au-dessus : la partie vient sous les yeux, sans bouger si elle y est déjà.
  useEffect(() => {
    // Une promesse sur les navigateurs récents : l'effet ne doit pas la rendre.
    void section.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);
  // La position montrée, en coups joués ; on part de là où la partie a basculé.
  const [at, setAt] = useState(turn.ply);
  const go = (next: number) => setAt(Math.min(game.moves.length, Math.max(0, next)));
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return;
    go(at + (event.key === 'ArrowLeft' ? -1 : 1));
    event.preventDefault();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  const path = useMemo(() => game.moves.slice(0, at), [game, at]);
  const arrows = useMemo(() => arrowsAt(lost, at), [lost, at]);
  const chances = useMemo(() => positions.map((position) => chancesOf(position, game.side)), [positions, game.side]);
  const played = game.moves[turn.ply];
  const best = useMemo(() => betterMove(lost), [lost]);
  const answer = useMemo(() => threat(lost), [lost]);
  const ply = turn.ply + 1;
  const control = formatControl(game);
  const nameAt = (index: number) => `${index === 0 ? 'Start' : figurineMove(game.moves[index - 1], index)} · ${formatPercent(chances[index])}`;
  return (
    <section ref={section} aria-label="The game" className="grid scroll-my-4 gap-5 border-t pt-5 @2xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" style={{ borderColor: COLOURS.sand }}>
      <div className="-mx-2 @2xl:mx-0">
        <ArrowBoard path={path} flipped={game.side === 'b'} arrows={arrows} />
        <Browse at={at} last={game.moves.length} onGo={go}>
          {nameAt(at)}
        </Browse>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="flex flex-wrap items-center gap-2 text-[18px] font-bold">
            {formatDay(game.playedAt)}
            {control && (
              <span className="rounded-full px-2.5 py-0.5 text-[14px] tabular-nums" style={{ background: COLOURS.sand }}>
                {control}
              </span>
            )}
            <button type="button" onClick={onClose} aria-label="Close the game" className="-my-2 ml-auto grid size-10 place-items-center rounded-full focus-visible:outline-2">
              ✕
            </button>
          </h3>
          <p className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
            {REASONS[reason].title} · you were {game.side === 'w' ? 'White' : 'Black'} · {game.score === 0 ? 'lost' : 'drawn'}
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
          {best && (
            <>
              {' '}
              The engine plays <strong style={{ color: ENGINE }}>{figurineMove(best, ply)}</strong>.
            </>
          )}
          {answer && (
            <>
              {' '}
              After your move, {game.side === 'w' ? 'Black' : 'White'} has{' '}
              <button type="button" onClick={() => go(turn.ply + 1)} className="rounded font-bold underline underline-offset-4 focus-visible:outline-2" style={{ color: ENGINE }}>
                {figurineMove(answer, ply + 1)}
              </button>
              .
            </>
          )}
        </p>
        <Chances chances={chances} turned={turn.ply} turnedLabel={turn.stillHeld ? 'Your last move' : 'Where it turned'} at={at} name={nameAt(at)} onGo={go} />
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {reason === 'opening' && (
            <Link to={mistakeHref(lost, tree)} className="grid min-h-11 place-items-center rounded-full px-5 text-[15px] font-bold focus-visible:outline-2" style={raised(true)}>
              Work on it in Repertoire
            </Link>
          )}
          <DoneButton done={done} onChange={onDone} />
          <LichessLink href={lichessGameAt(game, at)} />
        </span>
      </div>
    </section>
  );
}

const STEPS = [
  { label: 'Start of the game', to: () => 0, icon: 'M7 6v12M18 6l-8 6 8 6z' },
  { label: 'Previous move', to: (at: number) => at - 1, icon: 'M16 6l-8 6 8 6z' },
  { label: 'Next move', to: (at: number) => at + 1, icon: 'M8 6l8 6-8 6z' },
  { label: 'End of the game', to: (_: number, last: number) => last, icon: 'M17 6v12M6 6l8 6-8 6z' },
];

/** Sous l'échiquier : reculer, avancer, et entre les deux le dernier coup joué avec les chances du joueur. */
function Browse({ at, last, onGo, children }: { at: number; last: number; onGo: (at: number) => void; children: ReactNode }) {
  const button = ({ label, to, icon }: (typeof STEPS)[number]) => {
    const target = to(at, last);
    // `aria-disabled` : arrivé au bout, le bouton garde le focus du clavier.
    return (
      <button key={label} type="button" aria-label={label} onClick={() => onGo(target)} aria-disabled={target === at || target < 0 || target > last} className="grid size-11 place-items-center rounded-full focus-visible:outline-2 aria-disabled:opacity-35">
        <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
      </button>
    );
  };
  return (
    <nav aria-label="Browse the game" className="mt-2 flex items-center justify-between">
      <span className="flex">{STEPS.slice(0, 2).map(button)}</span>
      <span role="status" className="whitespace-nowrap text-[15px] font-bold tabular-nums max-[359px]:text-[13px]">
        {children}
      </span>
      <span className="flex">{STEPS.slice(2).map(button)}</span>
    </nav>
  );
}

interface ChancesProps {
  chances: readonly number[];
  turned: number;
  turnedLabel: string;
  at: number;
  name: string;
  onGo: (at: number) => void;
}

function Chances({ chances, turned, turnedLabel, at, name, onGo }: ChancesProps) {
  const last = chances.length - 1;
  const x = (index: number) => (index / last) * 400;
  const y = (share: number) => 4 + (1 - share) * 112;
  const point = (event: MouseEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    onGo(Math.round(((event.clientX - left) / width) * last));
  };
  return (
    <figure className="flex flex-col gap-1">
      {/* Au doigt, seul un toucher compte : faire défiler la page en passant sur la courbe ne change pas de coup. */}
      <div
        // Un lecteur d'écran « clique » le curseur lui-même, sans position : ce clic-là ne compte pas.
        onClick={(event) => !(event.target instanceof HTMLInputElement) && point(event)}
        onPointerDown={(event) => event.pointerType === 'mouse' && event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={(event) => event.pointerType === 'mouse' && event.buttons === 1 && point(event)}
        className="relative cursor-pointer select-none rounded-lg focus-within:outline-2"
      >
        <svg viewBox="0 0 400 120" className="w-full" aria-hidden="true">
          <rect width="400" height="120" rx="8" fill={COLOURS.cream} />
          <line x1="0" x2="400" y1={y(0.5)} y2={y(0.5)} stroke={COLOURS.sand} strokeWidth="1.5" />
          <line x1={x(turned)} x2={x(turned)} y1="0" y2="120" stroke={COLOURS.terracotta} strokeWidth="1.5" strokeDasharray="4 3" />
          <polyline points={chances.map((share, index) => `${x(index)},${y(share)}`).join(' ')} fill="none" stroke={COLOURS.leaf} strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx={x(at)} cy={y(chances[at])} r="5" fill={at === turned ? COLOURS.terracotta : COLOURS.leaf} />
        </svg>
        {/* Le même déplacement pour le clavier et les lecteurs d'écran. */}
        <input type="range" min={0} max={last} value={at} onChange={(event) => onGo(Number(event.target.value))} aria-label="Move of the game" aria-valuetext={name} className="pointer-events-none absolute inset-0 m-0 h-full w-full opacity-0" />
      </div>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]" style={{ color: COLOURS.leafSoft }}>
        Your winning chances. Click the curve, or ← → to browse.
        <button type="button" onClick={() => onGo(turned)} aria-disabled={at === turned} className="rounded font-semibold underline underline-offset-4 focus-visible:outline-2 aria-disabled:opacity-35" style={{ color: COLOURS.terracotta }}>
          {turnedLabel}
        </button>
      </figcaption>
    </figure>
  );
}
