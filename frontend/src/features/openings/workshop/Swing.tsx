import { figurineMove } from '../domain/notation';
import { formatPercent } from '../flame/format';
import { COLOURS, ENGINE } from './theme';

interface SwingProps {
  /** Le rang du coup, 1 pour le premier des Blancs. */
  ply: number;
  played: string;
  before: number;
  after: number;
  /** Le coup du moteur, s'il en joue un autre. */
  best?: string | null;
  /** Ce que l'adversaire avait après le coup joué. */
  threat?: string | null;
}

/** Une erreur d'un coup d'œil : le coup joué, les chances de gain avant → après, et ce que le moteur jouait. */
export function Swing({ ply, played, before, after, best, threat }: SwingProps) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[17px] font-bold">
      <span style={{ color: COLOURS.terracotta }}>
        <span aria-hidden="true">✗ </span>
        <span className="sr-only">You played </span>
        {figurineMove(played, ply)}
      </span>
      <span className="tabular-nums" title="Your winning chances">
        <span className="sr-only">Your winning chances, from </span>
        {formatPercent(before)} <span aria-hidden="true">→</span>
        <span className="sr-only"> to </span> <span style={{ color: COLOURS.terracotta }}>{formatPercent(after)}</span>
      </span>
      {best && best !== played && <EngineMove san={best} ply={ply} />}
      {threat && (
        <span className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold" style={{ color: COLOURS.leafSoft }}>
            threat
          </span>
          {figurineMove(threat, ply + 1)}
        </span>
      )}
    </p>
  );
}

/** Le coup du moteur, sous son étiquette bleue. */
export function EngineMove({ san, ply }: { san: string; ply: number }) {
  return (
    <span className="flex items-center gap-1.5" style={{ color: ENGINE }}>
      <span className="rounded-full px-1.5 text-[11px] font-extrabold text-white" style={{ background: ENGINE }}>
        engine
      </span>
      {figurineMove(san, ply)}
    </span>
  );
}
