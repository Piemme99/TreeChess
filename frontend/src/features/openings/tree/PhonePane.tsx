import { useMemo } from 'react';
import { PlayableBoard } from '../board/PlayableBoard';
import { CandidateTable } from '../checks/BuildPanel';
import { figurineMove } from '../domain/notation';
import { isPlayerMove } from '../domain/openingTree';
import type { Side } from '../domain/playedGame';
import { repertoireMovesAt } from '../domain/repertoire';
import { costlyOf, playable, withExplored } from '../position/arrows';
import { MistakeCard } from '../points/MistakeCard';
import { COLOURS, REPERTOIRE } from '../workshop/theme';
import { LineStrip } from './LineStrip';
import { GapCard, OffRepertoire, PractiseLink, PriorityCard, RemoveMove, SettleCard, StoppedCard, type PositionPaneProps } from './PositionPane';
import { usePositionFacts } from './positionFacts';
import type { MapNode } from './repertoireMap';
import { useExploration } from './useExploration';

interface PhonePaneProps extends PositionPaneProps {
  /** Aller à un nœud de la carte : un coup qui transpose mène à la ligne qui porte la position. */
  onSelect: (key: string) => void;
}

/** Le téléphone, comme l'analyse de Lichess : l'échiquier d'abord, la ligne dessous, puis ce qu'on peut jouer ici. */
export function PhonePane(props: PhonePaneProps) {
  const { side, path, trail, node, steps, priority, actions, onLead, onSkip, onNextPriority, onRemove, onGoToWeak, onMove, onJump, onSelect } = props;
  const facts = usePositionFacts(props);
  const { inRepertoire, prioritised, settling } = facts;
  const asking = props.recall?.asking ?? false;
  // Un coup du tableau, sous l'échiquier, y remonte.
  const { position, candidates } = useExploration({ side, path, games: props.games, repertoire: props.repertoire, play: (san) => onJump([...path, san]), enabled: !asking, avoid: costlyOf(facts.arrows) });
  const recommended = candidates.recommended?.san;
  const arrows = useMemo(() => (asking ? facts.arrows : withExplored(facts.arrows, recommended, null)), [asking, facts.arrows, recommended]);
  const suggestions = useMemo(() => playable(arrows), [arrows]);
  const planned = useMemo(() => new Set(repertoireMovesAt(props.repertoire, position.fen).map((move) => move.san)), [props.repertoire, position.fen]);

  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-2">
        <PlayableBoard path={path} flipped={side === 'b'} arrows={arrows} suggestions={suggestions} onMove={onMove} />
      </div>
      <LineStrip path={path} trail={trail} known={node.path.length} lichess={props.lichess} onJump={onJump} />
      <div className="flex flex-col gap-3 empty:hidden">
        {props.mistake && <MistakeCard {...props.mistake} />}
        {settling && <SettleCard steps={steps} facts={facts} actions={actions} onSkip={onSkip} rank={props.priorityRank ?? node.priority} recall={props.recall} />}
        {prioritised && !settling && (
          <PriorityCard priority={priority!} rank={props.priorityRank ?? node.priority!} total={props.priorityCount} facts={facts} waiting={steps.length} onLead={onLead} onNextPriority={onNextPriority} onDone={props.onDonePriority} onGoToWeak={onGoToWeak} />
        )}
        {props.stopped && props.stopped.moves.length > 0 && !asking && <StoppedCard stopped={props.stopped} ply={node.path.length + 1} />}
        {props.gap && <GapCard gap={props.gap} />}
      </div>
      {asking || props.gap ? null : inRepertoire ? (
        <MoveTable side={side} node={node} onSelect={onSelect} />
      ) : (
        <OffRepertoire path={path} node={node} facts={facts} addable={props.addable} onAdd={props.onAddLine} onJump={onJump} />
      )}
      {!asking && (
        <div className="rounded-2xl px-4 py-3" style={{ background: COLOURS.paper }}>
          <CandidateTable builder={position} candidates={candidates} onPoint={() => undefined} compact planned={planned} />
        </div>
      )}
      {props.practise && <PractiseLink {...props.practise} />}
      {onRemove && <RemoveMove path={path} onRemove={onRemove} />}
    </div>
  );
}

interface Below {
  settle: number;
  priority?: number;
}

/** Ce que porte un nœud et tout ce qui est sous lui : la liste ne montre qu'un étage à la fois. */
function marksBelow(root: MapNode): Map<string, Below> {
  const marks = new Map<string, Below>();
  const walk = (node: MapNode): Below => {
    const below: Below = node.stub ? { settle: 0 } : { settle: node.toSettle, priority: node.priority };
    for (const child of node.children) {
      const sub = walk(child);
      below.settle += sub.settle;
      if (sub.priority !== undefined && (below.priority === undefined || sub.priority < below.priority)) below.priority = sub.priority;
    }
    marks.set(node.key, below);
    return below;
  };
  walk(root);
  return marks;
}

/** Les coups du répertoire ici, comme le tableau de l'explorateur : un coup touché se joue. */
function MoveTable({ side, node, onSelect }: { side: Side; node: MapNode; onSelect: (key: string) => void }) {
  const marks = useMemo(() => marksBelow(node), [node]);
  const children = [...node.children].sort((a, b) => b.games - a.games);
  const total = Math.max(1, children.reduce((sum, child) => sum + child.games, 0));
  const mine = isPlayerMove(side, node.ply + 1);

  return (
    <section aria-label="Repertoire" className="flex flex-col overflow-hidden rounded-2xl" style={{ background: COLOURS.paper }}>
      <span className="flex items-baseline justify-between px-4 pt-3 pb-1.5 text-[12px] font-semibold" style={{ color: COLOURS.leafSoft }}>
        <span>{mine ? 'Your moves' : 'Their replies'}</span>
        {children.length > 0 && <span>games · 12 months</span>}
      </span>
      <ul className="flex flex-col">
        {children.map((child) => {
          const below = marks.get(child.key)!;
          return (
            <li key={child.key} style={{ borderTop: `1px solid ${COLOURS.sand}` }}>
              <button type="button" onClick={() => onSelect(child.owner ?? child.key)} className="flex min-h-12 w-full items-center gap-3 px-4 text-left focus-visible:outline-2">
                <span className="w-[4.5rem] shrink-0 text-[16px] font-extrabold" style={{ color: mine ? REPERTOIRE : COLOURS.leaf }}>
                  {figurineMove(child.san!, child.ply)}
                </span>
                {child.stub ? (
                  <span className="flex-1 text-[13px]" style={{ color: COLOURS.leafSoft }}>
                    transposes
                  </span>
                ) : (
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: COLOURS.sand }}>
                    <span className="block h-full rounded-full" style={{ width: `${(child.games / total) * 100}%`, background: COLOURS.sage }} />
                  </span>
                )}
                <span className="w-9 text-right text-[13px] tabular-nums" style={{ color: COLOURS.leafSoft }}>
                  {child.stub ? '' : child.games}
                </span>
                <span className="flex w-14 shrink-0 items-center justify-end gap-1">
                  {below.priority !== undefined && <Target />}
                  {below.settle > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-extrabold text-white" style={{ background: COLOURS.terracotta }} title="To settle, here or further">
                      {below.settle}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
        {children.length === 0 && (
          <li className="px-4 pb-3 text-[14px]" style={{ color: COLOURS.leafSoft }}>
            {mine ? 'Repertoire stops here' : 'No reply prepared'}
          </li>
        )}
      </ul>
    </section>
  );
}

/** Une priorité sur ce coup ou plus loin : une cible, comme la carte « Priority » qui l'explique. */
function Target() {
  return (
    <svg viewBox="0 0 20 20" className="size-[18px]" aria-label="Weak opening, here or further" role="img">
      <title>Weak opening, here or further</title>
      <circle cx="10" cy="10" r="8" fill="none" stroke={COLOURS.leaf} strokeWidth="2" />
      <circle cx="10" cy="10" r="4" fill="none" stroke={COLOURS.leaf} strokeWidth="2" />
      <circle cx="10" cy="10" r="1.3" fill={COLOURS.leaf} />
    </svg>
  );
}
