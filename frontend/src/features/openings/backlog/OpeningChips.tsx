import { useEffect, useRef, type ReactNode } from 'react';
import { COLOURS } from '../workshop/theme';
import type { BacklogOpening } from './openings';

/** Ce qu'il reste, ouverture par ouverture : en choisir une ne donne plus que ses points, « All » revient au plus coûteux d'abord. */
export function OpeningChips({ openings, total, chosen, here, onChoose }: { openings: readonly BacklogOpening[]; /** « 66+ » tant que d'autres points peuvent arriver. */ total: string; chosen: string | null; /** L'ouverture du point sous les yeux. */ here?: string; onChoose: (key: string | null) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const shown = chosen ?? here;
  useEffect(() => {
    strip.current?.querySelector('[data-here]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [shown]);
  useEffect(() => {
    const element = strip.current!;
    // Une souris n'a qu'une molette verticale : sur la barre, elle fait défiler les ouvertures. React l'écoute sans pouvoir retenir la page.
    const turn = (event: WheelEvent) => {
      if (event.deltaX || element.scrollWidth <= element.clientWidth) return;
      event.preventDefault();
      element.scrollLeft += event.deltaY;
    };
    element.addEventListener('wheel', turn, { passive: false });
    return () => element.removeEventListener('wheel', turn);
  }, []);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <Chip selected={!chosen} onClick={() => onChoose(null)} count={total}>
        All
      </Chip>
      <div
        ref={strip}
        role="group"
        aria-label="Openings left"
        className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-2 py-1 [scrollbar-width:none]"
        style={{ maskImage: 'linear-gradient(to right, transparent, black 0.5rem, black calc(100% - 1.5rem), transparent)' }}
      >
        {openings.map(({ key, side, name, left }) => (
          <Chip key={key} selected={key === chosen} here={key === shown} onClick={() => onChoose(key)} count={left}>
            <span role="img" aria-label={side === 'w' ? 'White' : 'Black'} title={side === 'w' ? 'White' : 'Black'} className="size-2.5 rounded-full" style={{ background: side === 'w' ? 'white' : 'black', boxShadow: `0 0 0 1px ${COLOURS.leafSoft}` }} />
            {name.replace(/ Defense$/, '')}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({ selected, here = false, count, onClick, children }: { selected: boolean; here?: boolean; count: number | string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-here={here || undefined}
      onClick={(event) => {
        onClick();
        // Cliquée à la souris, elle ne garde pas le clavier : Entrée passe au point suivant.
        if (event.detail) event.currentTarget.blur();
      }}
      className="flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-bold focus-visible:outline-2"
      style={selected ? { background: COLOURS.leaf, color: COLOURS.cream } : { background: COLOURS.sand, color: COLOURS.leaf, boxShadow: here ? `inset 0 0 0 1.5px ${COLOURS.leaf}` : undefined }}
    >
      {children}
      <span className="font-semibold tabular-nums opacity-70">{count}</span>
    </button>
  );
}
