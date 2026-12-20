import { Chess } from 'chess.js';
import { MotionConfig, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { resolveOpening } from '../../../shared/utils/openings';
import { ArrowBoard } from '../board/ArrowBoard';
import { PlayableBoard } from '../board/PlayableBoard';
import { ENGINE_DEPTH } from '../checks/useCandidates';
import { convertedCount, convertToday, keepsWin, slipsOf, type Slip } from '../domain/convert';
import { uciToSan } from '../domain/diagnosis';
import { chancesOf } from '../domain/habits';
import { lichessGameAt } from '../domain/lichessLink';
import { figurineMove } from '../domain/notation';
import { formatPercent } from '../flame/format';
import { useAnalysedGames } from '../home/useDiagnosis';
import { replayLine } from '../position/replay';
import { formatShortDay } from '../replay/formatDay';
import { useEngineFailed, useEvaluations } from '../services/engine';
import { TaskBar, TaskDone } from '../workshop/Task';
import { BOARD_BESIDE, BOARD_CELL, SIDE_BELOW, SIDE_TOP, TASK_MAIN } from '../workshop/taskLayout';
import { COLOURS, ENGINE, FONT_FAMILY, raised, REPERTOIRE, SPRING, tile } from '../workshop/theme';
import { useWorkshopFont } from '../workshop/useWorkshopFont';
import { todayIso, useConvert } from './useConvert';

// Le nom d'une ouverture se lit sur ses premiers coups.
const OPENING_PLIES = 24;

/**
 * Convertir ses positions gagnées (DECISIONS.md, « Weak point #1 ») : chaque jour, trois positions de ses propres parties où
 * le joueur tenait le gain et l'a lâché. Il cherche un coup qui le garde ; le moteur juge.
 */
export function ConvertPage() {
  useWorkshopFont();
  const [today] = useState(todayIso);
  const { analysed, loaded } = useAnalysedGames();
  const slips = useMemo(() => slipsOf(analysed), [analysed]);
  const convert = useConvert(today);
  // La séance est fixée à l'ouverture : les analyses qui arrivent pendant ne la changent pas.
  const [session, setSession] = useState<{ positions: Slip[]; done: number } | null>(null);
  useEffect(() => {
    if (loaded && session === null) setSession(convertToday(slips, convert.state, today));
  }, [loaded, session, slips, convert.state, today]);
  const [index, setIndex] = useState(0);
  const [kept, setKept] = useState(0);

  const positions = session?.positions ?? [];
  const slip = positions[index];
  const over = session !== null && index >= positions.length;
  const converted = convertedCount(slips, convert.state);
  const answer = (right: boolean) => {
    convert.answer(slip!.game.key, right);
    if (right) setKept((count) => count + 1);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pb-16" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
        <TaskBar title="Convert your wins" progress={slip ? `${index + 1} of ${positions.length}` : session ? 'done' : undefined} />
        <main className={TASK_MAIN}>
          {session === null && (
            <p role="status" className="px-1 pt-4 text-[15px]" style={{ color: COLOURS.leafSoft }}>
              Reading your games…
            </p>
          )}
          {over && !positions.length && (
            <TaskDone title={session.done ? 'Done for today' : 'Nothing to convert today'}>
              <p>{session.done ? 'Three new positions tomorrow.' : 'Come back tomorrow, or after your next games.'}</p>
              {slips.length > 0 && <p>Wins converted: {converted} of {slips.length}</p>}
            </TaskDone>
          )}
          {over && positions.length > 0 && (
            <TaskDone title={`${kept} of ${positions.length} wins kept`}>
              <p>{positions.length - kept ? `${positions.length - kept} to try again tomorrow` : 'Nothing let go'}</p>
              <p>
                Wins converted: <strong>{converted}</strong> of {slips.length}
              </p>
            </TaskDone>
          )}
          {slip && <ConvertStep key={slip.game.key} slip={slip} last={index === positions.length - 1} onAnswer={answer} onNext={() => setIndex((at) => at + 1)} />}
        </main>
      </div>
    </MotionConfig>
  );
}

function ConvertStep({ slip, last, onAnswer, onNext }: { slip: Slip; last: boolean; onAnswer: (right: boolean) => void; onNext: () => void }) {
  const { game } = slip;
  const table = useOpeningTable();
  const path = useMemo(() => game.moves.slice(0, slip.ply), [game.moves, slip.ply]);
  const fen = useMemo(() => replayLine(path).fens.at(-1)!, [path]);
  const opening = useMemo(() => (table ? resolveOpening(replayLine(game.moves.slice(0, OPENING_PLIES)).fens, table)?.name : undefined), [table, game.moves]);
  const bestSan = uciToSan(fen, slip.best) ?? undefined;
  const ply = slip.ply + 1;
  const flipped = game.side === 'b';

  const [tried, setTried] = useState<string | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const after = useMemo(() => {
    if (!tried) return [];
    const chess = new Chess(fen);
    chess.move(tried);
    return [chess.fen()];
  }, [fen, tried]);
  const judging = tried !== null && tried !== bestSan;
  const evaluation = useEvaluations(after, ENGINE_DEPTH, judging).get(after[0] ?? '');
  const engineFailed = useEngineFailed();
  const chances = evaluation ? chancesOf(evaluation, game.side) : null;
  const right = tried === null ? null : chances !== null ? keepsWin(tried, bestSan, chances) : tried === bestSan ? true : null;
  // Sans moteur sur cet appareil, un autre coup que celui du moteur ne peut pas être jugé : rien n'est compté.
  const unjudged = tried !== null && right === null && engineFailed;

  // Une seule réponse compte par position : le premier essai, ou « Show me ».
  const answered = useRef(false);
  useEffect(() => {
    if (answered.current || right === null) return;
    answered.current = true;
    onAnswer(right);
  }, [right, onAnswer]);
  const showMe = () => {
    setGaveUp(true);
    if (answered.current) return;
    answered.current = true;
    onAnswer(false);
  };

  const revealed = gaveUp || right !== null || unjudged;
  const arrows = [
    { san: slip.played, share: 1, kind: 'costly' as const },
    ...(bestSan && bestSan !== slip.played ? [{ san: bestSan, share: 1, kind: 'engine' as const }] : []),
    ...(tried && tried !== bestSan && tried !== slip.played ? [{ san: tried, share: 1, kind: 'neutral' as const }] : []),
  ];

  return (
    <div className={BOARD_BESIDE}>
      <div className={SIDE_TOP}>
        <p className="px-1 text-[14px]" style={{ color: COLOURS.leafSoft }}>
          Your game of {formatShortDay(game.playedAt)}
          {opening ? `, ${opening}` : ''} as {game.side === 'w' ? 'White' : 'Black'} · move {Math.ceil(ply / 2)}
        </p>
      </div>
      <div className={`-mx-2 lg:mx-0 ${BOARD_CELL}`}>
        {revealed ? <ArrowBoard path={path} flipped={flipped} arrows={arrows} /> : <PlayableBoard path={path} flipped={flipped} onMove={(san) => tried === null && setTried(san)} />}
      </div>
      <div className={`flex flex-col gap-3 ${SIDE_BELOW}`}>
        {!revealed && tried === null && (
          <section className="flex flex-col gap-3 rounded-2xl px-4 py-3.5" style={tile(COLOURS.paper)}>
            <p className="text-[16px] font-bold leading-snug">You are winning ({formatPercent(slip.before)}). Keep it: play your move.</p>
            <p className="text-[14px] leading-snug" style={{ color: COLOURS.leafSoft }}>
              Before you move, list their checks, captures and threats.
            </p>
            <button type="button" onClick={showMe} className="self-start rounded-lg py-1 text-[14px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2" style={{ color: COLOURS.leafSoft }}>
              Show me
            </button>
          </section>
        )}
        {!revealed && tried !== null && (
          <section className="flex flex-col gap-2 rounded-2xl px-4 py-3" style={tile(COLOURS.paper)}>
            <p role="status" className="text-[16px] font-bold">
              {figurineMove(tried, ply)}: the engine is looking…
            </p>
            <button type="button" onClick={showMe} className="self-start rounded-lg py-1 text-[14px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2" style={{ color: COLOURS.leafSoft }}>
              Show me
            </button>
          </section>
        )}
        {revealed && (
          <section className="flex flex-col gap-3 rounded-2xl px-4 py-3.5" style={raised(false)}>
            {unjudged && tried !== null && (
              <p role="status" className="text-[15px] font-semibold leading-snug" style={{ color: COLOURS.leafSoft }}>
                No engine on this device to judge {figurineMove(tried, ply)}: this one doesn't count.
              </p>
            )}
            {tried !== null && right !== null && (
              <p role="status" className="text-[17px] font-bold leading-snug" style={{ color: right ? REPERTOIRE : COLOURS.terracotta }}>
                {right
                  ? `✓ ${figurineMove(tried, ply)} keeps the win${chances !== null ? ` (${formatPercent(chances)})` : ''}.`
                  : tried === slip.played
                    ? `${figurineMove(tried, ply)} again: the move that let it go.`
                    : `${figurineMove(tried, ply)} lets it go${chances !== null ? `: ${formatPercent(chances)}` : ''}.`}
              </p>
            )}
            <p className="text-[15px] leading-snug">
              In the game you played <strong style={{ color: COLOURS.terracotta }}>{figurineMove(slip.played, ply)}</strong>: from {formatPercent(slip.before)} to{' '}
              {formatPercent(slip.after)}.
              {bestSan && bestSan !== slip.played && (
                <>
                  {' '}
                  The engine plays <strong style={{ color: ENGINE }}>{figurineMove(bestSan, ply)}</strong>.
                </>
              )}
            </p>
            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <a href={lichessGameAt(game, slip.ply)} target="_blank" rel="noreferrer" className="rounded-lg py-1.5 text-[13px] font-semibold underline underline-offset-4 focus-visible:outline-2" style={{ color: COLOURS.leaf }}>
                The whole game on Lichess ↗
              </a>
              <motion.button type="button" onClick={onNext} whileTap={{ scale: 0.97 }} transition={SPRING} className="rounded-full px-5 py-2.5 text-[15px] font-bold focus-visible:outline-2" style={raised(true)}>
                {last ? 'Finish' : 'Next position'}
              </motion.button>
            </span>
          </section>
        )}
      </div>
    </div>
  );
}
