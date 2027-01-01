import { Link } from 'react-router';
import { uciToSan } from '../domain/diagnosis';
import { formatControl } from '../domain/fullGame';
import type { LostGame } from '../domain/lostGames';
import { figurineMove } from '../domain/notation';
import { formatPercent } from '../flame/format';
import { replayLine } from '../position/replay';
import { formatDay } from '../replay/formatDay';
import { COLOURS, ENGINE } from '../workshop/theme';
import { DoneButton } from './DoneButton';

/** L'erreur d'ouverture d'où l'on vient (Home), posée sur la position du Repertoire où elle a été jouée. */
export interface ShownMistake {
  lost: LostGame;
  /** L'échiquier est sur la position de l'erreur. */
  here: boolean;
  onBack: () => void;
  gameHref: string;
  done: boolean;
  onDone: (done: boolean) => void;
}

export function MistakeCard({ lost: { game, turn, positions }, here, onBack, gameHref, done, onDone }: ShownMistake) {
  const ply = turn.ply + 1;
  const played = figurineMove(game.moves[turn.ply], ply);
  const best = uciToSan(replayLine(game.moves.slice(0, turn.ply)).fens.at(-1)!, positions[turn.ply].best);
  return (
    <section aria-label="Your opening mistake" className="flex flex-col gap-2 rounded-2xl px-4 py-3.5 text-[14px]" style={{ background: COLOURS.paper, boxShadow: `inset 0 0 0 1.5px ${COLOURS.terracotta}` }}>
      <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: COLOURS.terracotta }}>
        Opening mistake
      </span>
      <p className="text-[13px]" style={{ color: COLOURS.leafSoft }}>
        {[formatDay(game.playedAt), formatControl(game), game.score === 0 ? 'lost' : 'drawn'].filter(Boolean).join(' · ')}
      </p>
      <p className="text-[15px] leading-snug">
        You played <strong style={{ color: COLOURS.terracotta }}>{played}</strong>: from {formatPercent(turn.before)} to {formatPercent(turn.after)}.
        {best && best !== game.moves[turn.ply] && (
          <>
            {' '}
            The engine plays <strong style={{ color: ENGINE }}>{figurineMove(best, ply)}</strong>.
          </>
        )}
      </p>
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
        <DoneButton done={done} onChange={onDone} />
        {!here && (
          <button type="button" onClick={onBack} className="rounded underline underline-offset-4 focus-visible:outline-2">
            ← Back to the mistake
          </button>
        )}
        <Link to={gameHref} className="rounded underline underline-offset-4 focus-visible:outline-2">
          See the game →
        </Link>
      </span>
    </section>
  );
}
