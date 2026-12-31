import { useMemo } from 'react';
import { useOpeningLabel } from './useOpeningLabel';
import { figurineLine } from '../domain/notation';
import { replayLine } from '../position/replay';
import { COLOURS } from './theme';

/** `wrap` : sur grand écran, en colonne de côté, la ligne entière plutôt que coupée. Avant le premier coup, sa place est gardée : l'échiquier ne saute pas. */
export function LineName({ path, wrap = false }: { path: readonly string[]; wrap?: boolean }) {
  const fens = useMemo(() => replayLine(path).fens, [path]);
  const opening = useOpeningLabel(fens);
  return (
    <div className="flex min-w-0 flex-col px-1">
      <span className="text-[16px] font-bold leading-tight">{opening}</span>
      <span className={`truncate text-[14px] ${wrap ? 'lg:whitespace-normal' : ''}`} style={{ color: COLOURS.leafSoft }}>
        {path.length ? figurineLine(path) : '\u00a0'}
      </span>
    </div>
  );
}
