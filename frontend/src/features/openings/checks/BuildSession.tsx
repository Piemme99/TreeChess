import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { WithEvalBar } from '../board/EvalBar';
import { PlayableBoard } from '../board/PlayableBoard';
import { draftLines, draftMoves, type AddedMove } from '../domain/addition';
import type { PlayedGame } from '../domain/playedGame';
import { repertoireMovesAt, type Repertoire } from '../domain/repertoire';
import type { BoardArrow } from '../board/ArrowBoard';
import { useEngineBlind } from '../session/useJudgedSteps';
import { SPLIT_BOARD, SPLIT_ROW, SPLIT_SIDE, STACKED_BOARD } from '../tree/split';
import { ARROW } from '../workshop/theme';
import { BuildPanel } from './BuildPanel';
import { useBuilder, type BuildOrigin } from './useBuilder';
import { useCandidates } from './useCandidates';

const KEYS = { ArrowLeft: 'back', ArrowRight: 'forward', ArrowUp: 'start', ArrowDown: 'end' } as const;

function useArrowKeys(navigate: (direction: (typeof KEYS)[keyof typeof KEYS]) => void) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const direction = KEYS[event.key as keyof typeof KEYS];
      if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      navigate(direction);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [navigate]);
}

function Swatch({ colour, children }: { colour: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-3 rounded" style={{ background: colour }} />
      {children}
    </span>
  );
}

interface BuildSessionProps {
  origin: BuildOrigin;
  /** Les parties du joueur avec ce côté, connues le jour du rejeu : ses habitudes. */
  games: readonly PlayedGame[];
  repertoire: Repertoire;
  /** Les coups acceptés, et les lignes du brouillon jusqu'à leur dernier coup. */
  onAccept: (moves: AddedMove[], lines: (readonly string[])[]) => void;
  onCancel: () => void;
  children?: ReactNode;
  /** Dans un volet : l'échiquier au-dessus du panneau, quelle que soit la largeur. */
  stacked?: boolean;
  /** Dans une page qui a déjà son <main> et ses marges. */
  nested?: boolean;
  /** Les lignes du brouillon à chaque coup joué, pour les montrer ailleurs (la carte). */
  onLines?: (lines: (readonly string[])[]) => void;
  /** La position sur l'échiquier, pour la nommer ailleurs. */
  onPath?: (path: readonly string[]) => void;
}

// Trois flèches au plus, comme partout : au-delà, l'échiquier ne se lit plus.
const MAX_ARROWS = 3;

/** Le joueur construit son ajout en jouant : l'échiquier devient jouable, le panneau le guide. */
export function BuildSession({ origin, games, repertoire, onAccept, onCancel, children, stacked = false, nested = false, onLines, onPath }: BuildSessionProps) {
  const builder = useBuilder(origin, games);
  useEffect(() => onLines?.(draftLines(builder.draft)), [builder.draft, onLines]);
  useEffect(() => onPath?.(builder.path), [builder.path, onPath]);
  const candidates = useCandidates(builder);
  const blind = useEngineBlind();
  useArrowKeys(builder.navigate);
  // Un coup pointé n'a de sens que dans sa position : joué, il serait illégal dans la suivante.
  const [pointedAt, setPointedAt] = useState<{ fen: string; san: string } | null>(null);
  const pointed = pointedAt?.fen === builder.fen ? pointedAt.san : null;
  const engine = builder.playerToMove ? (candidates.here?.san ?? null) : null;
  const atStart = origin.played !== undefined && builder.path.length === builder.start.length;
  // Quand le moteur jouerait le coup de la partie, la flèche est à lui : l'orange dit plus que le rouge.
  const agree = atStart && engine === origin.played;
  const arrows = useMemo((): BoardArrow[] => {
    const shown = repertoireMovesAt(repertoire, builder.fen)
      .slice(0, MAX_ARROWS)
      .map((move): BoardArrow => ({ san: move.san, kind: 'repertoire', share: 0.5 }));
    // Le coup de la partie reste rouge même s'il est candidat : c'est lui qu'on juge.
    if (atStart && !agree) shown.push({ san: origin.played!, kind: 'costly', share: 0.5 });
    const ranked = [...candidates.rows].sort((a, b) => Number(b.engine) - Number(a.engine) || (b.share ?? 0) - (a.share ?? 0) || b.mine - a.mine);
    for (const row of ranked) {
      if (shown.some((arrow) => arrow.san === row.san)) continue;
      if (shown.length >= MAX_ARROWS && row.san !== pointed) continue;
      shown.push({ san: row.san, kind: row.engine ? 'engine' : 'neutral', share: Math.max(row.share ?? 0.2, 0.2), emphasis: row.engine || row.san === pointed });
    }
    return shown;
  }, [repertoire, builder.fen, candidates.rows, atStart, agree, origin.played, pointed]);
  const suggestions = useMemo(() => arrows.flatMap((arrow) => ('kind' in arrow && arrow.kind === 'costly' ? [] : [arrow.san])), [arrows]);
  const fresh = useMemo(() => {
    const added = draftMoves(builder.draft);
    return builder.draft.filter((_, index) => !repertoire.moves.get(added[index].position)?.some((move) => move.san === added[index].san));
  }, [builder.draft, repertoire]);

  const Wrapper = stacked || nested ? 'div' : 'main';
  return (
    <Wrapper
      className={
        stacked
          ? `flex flex-col gap-4 ${SPLIT_ROW}`
          : `mx-auto flex max-w-[84rem] flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,30rem)_1fr] lg:gap-10 ${nested ? 'w-full' : 'px-4 pt-6 lg:px-8 lg:pt-8'}`
      }
    >
      <aside
        aria-label="Position"
        className={`flex flex-col gap-3 self-start ${stacked ? `-mx-2 lg:mx-auto lg:w-full ${STACKED_BOARD} ${SPLIT_BOARD}` : `lg:sticky ${nested ? 'lg:top-20' : 'lg:top-6'}`}`}
      >
        <WithEvalBar evaluation={candidates.value} flipped={origin.side === 'b'} blind={blind}>
          <PlayableBoard path={builder.path} flipped={origin.side === 'b'} arrows={arrows} suggestions={suggestions} onMove={builder.play} />
        </WithEvalBar>
        <p className={`flex-wrap justify-center gap-x-3 gap-y-0.5 px-1 text-[11px] font-semibold ${stacked ? 'hidden lg:flex' : 'flex'}`} style={{ color: ARROW.neutral.colour }}>
          <Swatch colour={ARROW.repertoire.colour}>repertoire</Swatch>
          {engine && <Swatch colour={ARROW.engine.colour}>engine{agree && ' · your move'}</Swatch>}
          {atStart && !agree && <Swatch colour={ARROW.costly.colour}>your move</Swatch>}
          {arrows.some((arrow) => 'kind' in arrow && arrow.kind === 'neutral') && <Swatch colour={ARROW.neutral.colour}>other moves</Swatch>}
        </p>
      </aside>
      <div className={`flex min-w-0 flex-col ${stacked ? `gap-4 ${SPLIT_SIDE}` : 'gap-6 lg:gap-10'}`}>
        <BuildPanel
          compact={stacked}
          repertoire={repertoire}
          builder={builder}
          candidates={candidates}
          fresh={fresh}
          onPoint={(san) => setPointedAt(san ? { fen: builder.fen, san } : null)}
          onAccept={() => onAccept(draftMoves(fresh), draftLines(builder.draft))}
          onCancel={onCancel}
        />
        {children}
      </div>
    </Wrapper>
  );
}
