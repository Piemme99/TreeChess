import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowBoard } from '../board/ArrowBoard';
import { uciToSan } from '../domain/diagnosis';
import { chancesOf, reachedWon, type AnalysedGame } from '../domain/habits';
import { lichessGameAt } from '../domain/lichessLink';
import { lossReason, type Reason } from '../domain/lossReason';
import { figurineMove } from '../domain/notation';
import { turningPoint, type Phase, type TurningPoint } from '../domain/turningPoint';
import { formatPercent } from '../flame/format';
import { useAnalysedGames } from '../home/useDiagnosis';
import { replayLine } from '../position/replay';
import { formatShortDay } from '../replay/formatDay';
import { useReplayedSession } from '../session/useReplayedSession';
import { SourceGate } from '../source/SourceContext';
import { LichessLink } from '../workshop/LichessLink';
import { PageHeader } from '../workshop/PageHeader';
import { COLOURS, ENGINE, FONT_FAMILY, raised, tile } from '../workshop/theme';

/**
 * PROTOTYPE, à jeter ou à reprendre (route /dev/points, absente de la prod). Question : quel dessin dit le mieux où le joueur
 * perd ses points ? `?view=reasons` : la varicelle, un point par partie dans la case de sa raison ; `?view=phases` : des
 * barres, une par phase de la partie. Les deux ouvrent la partie au moment où elle a basculé.
 */
export function PointsLostPrototype() {
  return (
    <SourceGate>
      <PointsLost />
    </SourceGate>
  );
}

interface Lost extends AnalysedGame {
  turn: TurningPoint;
  reason: Reason;
  /** Le joueur a tenu une position gagnée dans cette partie. */
  wasWon: boolean;
}

const REASONS: Record<Reason, { title: string; text: string }> = {
  hanging: { title: 'Piece given away', text: 'They could take it at once' },
  tactic: { title: 'Caught by a tactic', text: 'Material lost within three moves' },
  mate: { title: 'Mate allowed', text: 'They had a forced mate' },
  clock: { title: 'Short on time', text: 'Under a tenth of your clock left' },
  other: { title: 'No clear reason', text: 'The position slipped away' },
};
const PHASES: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };

function PointsLost() {
  const { replay } = useReplayedSession();
  const { window, analysed, loaded } = useAnalysedGames();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'phases' ? 'phases' : 'reasons';
  const [chosen, setChosen] = useState<string | null>(null);

  const notWon = analysed.filter(({ game }) => game.score !== 1).length;
  const lost = useMemo(
    () =>
      analysed.flatMap(({ game, positions }): Lost[] => {
        const turn = turningPoint(game, positions);
        return turn ? [{ game, positions, turn, reason: lossReason(game, positions, turn), wasWon: reachedWon(positions, game.side) }] : [];
      }),
    [analysed],
  );
  const reasons = (Object.keys(REASONS) as Reason[])
    .map((reason) => ({ reason, games: lost.filter((one) => one.reason === reason) }))
    // La case sans raison reste la dernière : elle ne dit pas quoi travailler.
    .sort((a, b) => Number(a.reason === 'other') - Number(b.reason === 'other') || b.games.length - a.games.length);
  const shown = lost.find(({ game }) => game.key === chosen) ?? reasons[0].games.at(-1);

  return (
    <div className="min-h-screen pb-20" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
      <PageHeader replay={replay} />
      <main className="mx-auto flex max-w-[34rem] flex-col gap-5 px-4 pt-5 lg:max-w-[84rem] lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em]">Where you lose points</h1>
            <p className="text-[15px]" style={{ color: COLOURS.leafSoft }}>
              {loaded ? `${analysed.length} serious games${analysed.length < window.length ? ` of ${window.length} analysed` : ''} · ${notWon} not won` : 'Reading your games…'}
            </p>
          </div>
          <div role="group" aria-label="View" className="flex gap-1 rounded-full p-1" style={{ background: COLOURS.sand }}>
            {([['reasons', 'By reason'], ['phases', 'By phase']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setParams({ view: id }, { replace: true })} className="rounded-full px-4 py-1.5 text-[14px] font-bold focus-visible:outline-2" style={view === id ? { background: COLOURS.leaf, color: COLOURS.cream } : undefined}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {lost.length > 0 && (
          <div className="flex flex-col gap-2">
            {view === 'reasons' ? (
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
                {reasons.map(({ reason, games }) => (
                  <section key={reason} className={`flex flex-col gap-3 rounded-2xl p-4 ${reason === 'other' ? 'max-lg:col-span-2' : ''}`} style={tile(reason === 'other' ? COLOURS.sand : COLOURS.paper)}>
                    <div>
                      <h2 className="flex items-baseline justify-between gap-2 text-[16px] font-extrabold leading-tight">
                        {REASONS[reason].title}
                        <span className="text-[22px] tabular-nums">{games.length}</span>
                      </h2>
                      <p className="text-[13px] leading-snug" style={{ color: COLOURS.leafSoft }}>
                        {REASONS[reason].text}
                      </p>
                    </div>
                    <Dots games={games} shown={shown} onChoose={setChosen} />
                  </section>
                ))}
              </div>
            ) : (
              <section className="flex flex-col gap-4 rounded-2xl p-5" style={tile(COLOURS.paper)}>
                {(Object.keys(PHASES) as Phase[]).map((phase) => {
                  const games = lost.filter(({ turn }) => turn.phase === phase);
                  return (
                    <div key={phase} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3">
                      <h2 className="text-[16px] font-extrabold">{PHASES[phase]}</h2>
                      <Bar games={games} of={lost.length} shown={shown} onChoose={setChosen} />
                      <span className="text-right text-[22px] font-extrabold tabular-nums">{games.length}</span>
                    </div>
                  );
                })}
              </section>
            )}
            <p className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px]" style={{ color: COLOURS.leafSoft }}>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-full" style={{ background: COLOURS.terracotta }} /> you had a winning position
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-full" style={{ background: COLOURS.apricot }} /> you did not
              </span>
              <span>One mark is one game: click it to see where it turned.</span>
            </p>
          </div>
        )}
        {shown && <Turn key={shown.game.key} lost={shown} />}
      </main>
    </div>
  );
}

interface MarksProps {
  games: readonly Lost[];
  shown?: Lost;
  onChoose: (key: string) => void;
}

const nameOf = ({ game, turn }: Lost) => `${formatShortDay(game.playedAt)}, move ${Math.floor(turn.ply / 2) + 1}`;
const colourOf = (lost: Lost) => (lost.wasWon ? COLOURS.terracotta : COLOURS.apricot);

function Dots({ games, shown, onChoose }: MarksProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {games.map((lost) => (
        <button key={lost.game.key} type="button" title={nameOf(lost)} aria-label={nameOf(lost)} aria-pressed={lost === shown} onClick={() => onChoose(lost.game.key)} className="size-8 rounded-full transition-transform hover:scale-110 focus-visible:outline-2" style={{ background: colourOf(lost), boxShadow: lost === shown ? `0 0 0 2px ${COLOURS.paper}, 0 0 0 5px ${COLOURS.leaf}` : undefined }} />
      ))}
    </div>
  );
}

function Bar({ games, of, shown, onChoose }: MarksProps & { of: number }) {
  return (
    <div className="flex h-10 gap-px">
      {games.map((lost) => (
        <button key={lost.game.key} type="button" title={nameOf(lost)} aria-label={nameOf(lost)} aria-pressed={lost === shown} onClick={() => onChoose(lost.game.key)} className="h-full first:rounded-l-lg last:rounded-r-lg focus-visible:outline-2" style={{ width: `${100 / of}%`, background: lost === shown ? COLOURS.leaf : colourOf(lost) }} />
      ))}
    </div>
  );
}

/** La partie au moment où elle a basculé, et la courbe de ses chances : de quoi juger si le moment est le bon. */
function Turn({ lost: { game, positions, turn, reason } }: { lost: Lost }) {
  const path = game.moves.slice(0, turn.ply);
  const played = game.moves[turn.ply];
  const best = uciToSan(replayLine(path).fens.at(-1)!, positions[turn.ply].best);
  const ply = turn.ply + 1;
  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:gap-8">
      <ArrowBoard
        path={path}
        flipped={game.side === 'b'}
        arrows={[{ san: played, share: 1, kind: 'costly' }, ...(best && best !== played ? [{ san: best, share: 1, kind: 'engine' as const }] : [])]}
      />
      <div className="flex flex-col gap-4 self-start rounded-2xl p-5" style={raised(false)}>
        <div>
          <p className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
            {formatShortDay(game.playedAt)} · you were {game.side === 'w' ? 'White' : 'Black'} · {game.score === 0 ? 'lost' : 'drawn'}
          </p>
          <h2 className="text-[22px] font-extrabold leading-tight">
            {REASONS[reason].title} · {PHASES[turn.phase].toLowerCase()}
          </h2>
        </div>
        <p className="text-[16px] leading-snug">
          You played <strong style={{ color: COLOURS.terracotta }}>{figurineMove(played, ply)}</strong>: your chances went from <strong>{formatPercent(turn.before)}</strong> to{' '}
          <strong>{formatPercent(turn.after)}</strong>, and never came back.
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
