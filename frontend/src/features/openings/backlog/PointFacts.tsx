import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { uciToSan } from '../domain/diagnosis';
import { JUDGEMENT_MARK } from '../domain/judgement';
import { figurine, figurineMove } from '../domain/notation';
import { nodeAt, type OpeningTree } from '../domain/openingTree';
import { scoreRate } from '../domain/performance';
import { shownLine } from '../domain/priorities';
import { replayLine } from '../position/replay';
import { Swing } from '../workshop/Swing';
import { COLOURS, REPERTOIRE, tile } from '../workshop/theme';
import type { BacklogItem } from './queue';

const percent = (rate: number) => `${Math.round(rate * 100)}%`;
const gamesOf = (count: number) => `${count} ${count === 1 ? 'game' : 'games'}`;

/** Pourquoi ce point est là, en une ligne ; et la réponse que l'échiquier ne sait pas donner. */
export function PointFacts({ item, recent, level, gameHref, onRemove, onIgnore }: {
  item: BacklogItem;
  recent: OpeningTree;
  /** Les classements des adversaires lus sur l'explorateur, « 1600–2200 ». */
  level: string;
  /** La partie de l'erreur, sous les cases de Home. */
  gameHref?: string;
  onRemove: () => void;
  onIgnore: () => void;
}) {
  return (
    <section aria-label="Why" className="flex flex-col gap-2.5 rounded-2xl px-4 py-3.5 text-[15px] leading-snug" style={{ background: COLOURS.paper, boxShadow: `inset 0 0 0 1.5px ${COLOURS.terracotta}` }}>
      {item.kind === 'mistake' && <MistakeFacts item={item} gameHref={gameHref} />}
      {item.kind === 'weak' && <WeakFacts item={item} recent={recent} />}
      {item.kind === 'settle' && <StepFacts item={item} onIgnore={onIgnore} />}
      {item.kind === 'gap' && (
        <p>
          <strong>1 in {Math.max(1, Math.round(1 / item.gap.reach))} games</strong> · {level} · no answer
        </p>
      )}
      {item.kind === 'stopped' && <StoppedFacts item={item} onRemove={onRemove} />}
    </section>
  );
}

type Of<K extends BacklogItem['kind']> = Extract<BacklogItem, { kind: K }>;

function MistakeFacts({ item: { lost }, gameHref }: { item: Of<'mistake'>; gameHref?: string }) {
  const { game, turn, positions } = lost;
  const best = useMemo(() => uciToSan(replayLine(game.moves.slice(0, turn.ply)).fens.at(-1)!, positions[turn.ply].best), [game, turn.ply, positions]);
  return (
    <>
      <Swing ply={turn.ply + 1} played={game.moves[turn.ply]} before={turn.before} after={turn.after} best={best} />
      {gameHref && (
        <Link to={gameHref} className="self-start rounded text-[14px] font-semibold underline underline-offset-4 focus-visible:outline-2">
          See the game →
        </Link>
      )}
    </>
  );
}

function WeakFacts({ item: { priority }, recent }: { item: Of<'weak'>; recent: OpeningTree }) {
  const leak = useMemo(() => (priority.leak ? nodeAt(recent, shownLine(priority)) : undefined), [recent, priority]);
  const ply = priority.path.length;
  return (
    <>
      <p>
        <strong style={{ color: COLOURS.terracotta }}>{percent(priority.score)}</strong> after <strong>{figurineMove(priority.path[ply - 1], ply)}</strong> · {gamesOf(priority.games)} · avg {percent(priority.average)}
      </p>
      {leak && (
        <p>
          Worst reply <strong>{figurineMove(leak.san!, ply + 1)}</strong> · {percent(scoreRate(leak))} · {gamesOf(leak.games)}
        </p>
      )}
    </>
  );
}

function StepFacts({ item: { step }, onIgnore }: { item: Of<'settle'>; onIgnore: () => void }) {
  const ply = step.path.length + 1;
  const left = step.kind === 'left';
  const judgement = step.verdict?.judgement;
  return (
    <>
      <p>
        {left ? 'You played' : 'They played'}{' '}
        <strong style={{ color: left ? COLOURS.terracotta : undefined }}>
          {figurineMove(step.played, ply)}
          {judgement && <span title={judgement}>{JUDGEMENT_MARK[judgement]}</span>}
        </strong>
        {left && (
          <>
            , not <strong style={{ color: REPERTOIRE }}>{step.planned.map((san) => figurineMove(san, ply)).join(' · ')}</strong>
          </>
        )}{' '}
        · {gamesOf(step.games.length)}
      </p>
      {!left && <Answer onClick={onIgnore}>Not worth it</Answer>}
    </>
  );
}

function StoppedFacts({ item: { move }, onRemove }: { item: Of<'stopped'>; onRemove: () => void }) {
  const mine = figurineMove(move.san, move.path.length + 1);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <s className="text-[17px] font-bold">{mine}</s>
        <span aria-hidden="true">→</span>
        <ul aria-label={`Your last ${move.playedInstead.length} games here`} className="flex flex-wrap gap-1.5">
          {move.playedInstead.map((san, index) => (
            <li key={index} className="rounded-full px-2.5 py-0.5 font-bold" style={{ background: COLOURS.sand }}>
              {figurine(san)}
            </li>
          ))}
        </ul>
      </div>
      <Answer onClick={onRemove}>Remove {mine}</Answer>
    </>
  );
}

function Answer({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-10 self-start rounded-xl px-4 font-bold focus-visible:outline-2 focus-visible:outline-offset-2" style={{ ...tile(COLOURS.sand), color: COLOURS.leaf }}>
      {children}
    </button>
  );
}
