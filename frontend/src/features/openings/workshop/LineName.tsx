import { useMemo } from 'react';
import { useOpeningLabel } from './useOpeningLabel';
import { figurineLine } from '../domain/notation';
import { replayLine } from '../position/replay';
import { LichessLink } from './LichessLink';
import { COLOURS } from './theme';

/** `wrap` : sur grand écran, en colonne de côté, la ligne entière plutôt que coupée. Avant le premier coup, sa place est gardée : l'échiquier ne saute pas. */
export function LineName({ path, wrap = false, lichess }: { path: readonly string[]; wrap?: boolean; /** L'adresse de la position dans Lichess. */ lichess?: string }) {
  const fens = useMemo(() => replayLine(path).fens, [path]);
  const opening = useOpeningLabel(fens);
  return (
    <div className="flex min-w-0 flex-col px-1">
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-[16px] font-bold leading-tight">{opening}</span>
        {lichess && <LichessLink href={lichess} />}
      </span>
      <span className={`truncate text-[14px] ${wrap ? 'lg:whitespace-normal' : ''}`} style={{ color: COLOURS.leafSoft }}>
        {path.length ? figurineLine(path) : '\u00a0'}
      </span>
    </div>
  );
}
