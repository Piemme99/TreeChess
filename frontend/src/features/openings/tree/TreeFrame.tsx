import type { ReactNode } from 'react';
import { COLOURS } from '../workshop/theme';
import { TREE_SIZES, type TreeSize } from './treeSize';

const LABEL: Record<TreeSize, string> = { full: 'Full', mini: 'Mini', hidden: 'Hidden' };

/** La carte et le réglage de sa taille, au-dessus d'elle : posé dessus, il cacherait des coups. */
export function TreeFrame({ size, onSize, children }: { size: TreeSize; onSize: (size: TreeSize) => void; children?: ReactNode }) {
  return (
    <section aria-label="Repertoire tree" className="flex h-full flex-col gap-1.5">
      <div className="flex h-8 shrink-0 items-center gap-3 px-1">
        <h2 className="text-[13px] font-bold" style={{ color: COLOURS.leafSoft }}>
          Your tree
        </h2>
        <div role="group" aria-label="Tree size" className="ml-auto flex rounded-full p-0.5 text-[12px] font-bold" style={{ background: COLOURS.sand }}>
          {TREE_SIZES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === size}
              onClick={() => onSize(option)}
              className="rounded-full px-3 py-1 focus-visible:outline-2"
              style={option === size ? { background: COLOURS.leaf, color: COLOURS.cream } : { color: COLOURS.leaf }}
            >
              {LABEL[option]}
            </button>
          ))}
        </div>
      </div>
      {children && <div className="min-h-0 flex-1">{children}</div>}
    </section>
  );
}
