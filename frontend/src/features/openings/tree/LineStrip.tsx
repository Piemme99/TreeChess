import { useEffect, useMemo, useRef } from 'react';
import { useOpeningLabel } from '../workshop/useOpeningLabel';
import { figurineMove } from '../domain/notation';
import { lineThrough, replayLine } from '../position/replay';
import { LichessLink } from '../workshop/LichessLink';
import { COLOURS } from '../workshop/theme';

/** Le nom de l'ouverture et la ligne jouée, qui défile comme la barre de coups de Lichess ; un coup y ramène. */
export function LineStrip({ path, trail, known, lichess, onJump }: { path: readonly string[]; trail: readonly string[]; known: number; /** L'adresse de la position dans Lichess. */ lichess?: string; onJump: (path: readonly string[]) => void }) {
  const fens = useMemo(() => replayLine(path).fens, [path]);
  const opening = useOpeningLabel(fens);
  const line = lineThrough(path, trail);
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-current]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [path]);

  return (
    <div className="flex min-w-0 flex-col gap-1 px-1">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-[16px] font-bold leading-tight">{opening}</h2>
        {lichess && <LichessLink href={lichess} />}
      </div>
      {line.length > 0 && (
        <ol
          aria-label="Line"
          ref={strip}
          className="-mx-4 flex gap-0.5 overflow-x-auto whitespace-nowrap px-4 text-[15px] [scrollbar-width:none]"
          style={{ maskImage: 'linear-gradient(to right, transparent, black 1rem, black calc(100% - 1rem), transparent)' }}
        >
          {line.map((san, index) => {
            const ply = index + 1;
            const current = ply === path.length;
            const ahead = ply > path.length;
            const off = index >= known && !ahead;
            return (
              <li key={index} className="flex items-baseline" style={{ opacity: ahead ? 0.45 : 1 }}>
                {ply % 2 === 1 && (
                  <span className="pr-0.5 pl-1 text-[12px] tabular-nums" style={{ color: COLOURS.leafSoft }}>
                    {Math.ceil(ply / 2)}.
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onJump(line.slice(0, ply))}
                  aria-current={current ? 'step' : undefined}
                  className="min-h-10 min-w-9 rounded-md px-1.5 font-semibold focus-visible:outline-2"
                  style={current ? { background: off ? COLOURS.terracotta : COLOURS.leaf, color: COLOURS.cream } : { color: off ? COLOURS.terracotta : COLOURS.leaf }}
                >
                  {figurineMove(san, ply).replace(/^\d+(\.|…)/, '')}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
