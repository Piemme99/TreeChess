import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COLOURS } from '../workshop/theme';
import type { BacklogOpening } from './openings';

/** Ce qu'il reste, ouverture par ouverture : en choisir une ne donne plus que ses points, « All » revient au plus coûteux d'abord. */
export function OpeningChips({ openings, total, chosen, here, onChoose }: { openings: readonly BacklogOpening[]; /** « 66+ » tant que d'autres points peuvent arriver. */ total: string; chosen: string | null; /** L'ouverture du point sous les yeux. */ here?: string; onChoose: (key: string | null) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const shown = chosen ?? here;
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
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
  useEffect(() => {
    const element = strip.current!;
    const measure = () => setCut(element.scrollWidth > element.clientWidth + 1);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, [openings]);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current!.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', escape);
    };
  }, [open]);
  const choose = (key: string | null) => {
    setOpen(false);
    onChoose(key);
  };
  const chips = openings.map(({ key, side, name, left }) => (
    <Chip key={key} selected={key === chosen} here={key === shown} onClick={() => choose(key)} count={left}>
      <span role="img" aria-label={side === 'w' ? 'White' : 'Black'} title={side === 'w' ? 'White' : 'Black'} className="size-2.5 rounded-full" style={{ background: side === 'w' ? 'white' : 'black', boxShadow: `0 0 0 1px ${COLOURS.leafSoft}` }} />
      {name.replace(/ Defense$/, '')}
    </Chip>
  ));
  return (
    <div ref={box} className="relative flex min-w-0 flex-1 items-center gap-1.5">
      <Chip selected={!chosen} onClick={() => choose(null)} count={total}>
        All
      </Chip>
      <div
        ref={strip}
        role="group"
        aria-label="Openings left"
        className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-2 py-1 [scrollbar-width:none]"
        style={{ maskImage: 'linear-gradient(to right, transparent, black 0.5rem, black calc(100% - 1.5rem), transparent)' }}
      >
        {chips}
      </div>
      {(cut || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-label="All openings"
          title="All openings"
          onClick={() => setOpen(!open)}
          className="grid size-9 shrink-0 place-items-center rounded-full focus-visible:outline-2"
          style={open ? { background: COLOURS.leaf, color: COLOURS.cream } : { background: COLOURS.sand, color: COLOURS.leaf }}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
          </svg>
        </button>
      )}
      {/* Toutes d'un coup d'œil, par-dessus l'échiquier : rien ne bouge dessous. */}
      {open && (
        <div role="group" aria-label="All openings" className="absolute inset-x-0 top-full z-20 mt-2 flex max-h-[60vh] flex-wrap gap-2 overflow-y-auto rounded-2xl p-3" style={{ background: COLOURS.paper, boxShadow: '0 18px 40px -12px oklch(0.3 0.06 150 / 0.45)' }}>
          {chips}
        </div>
      )}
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
