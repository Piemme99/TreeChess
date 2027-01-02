import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { COLOURS } from '../workshop/theme';
import type { BacklogOpening } from './openings';

/** Ce qu'il reste, ouverture par ouverture : en choisir une ne donne plus que ses points, « All » revient au plus coûteux d'abord. */
export function OpeningChips({ openings, total, chosen, here, onChoose }: { openings: readonly BacklogOpening[]; /** « 66+ » tant que d'autres points peuvent arriver. */ total: string; chosen: string | null; /** L'ouverture du point sous les yeux. */ here?: string; onChoose: (key: string | null) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const shown = chosen ?? here;
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(0);
  // Les pastilles passent à la ligne, et seule la première se voit : aucun nom n'est coupé. Les autres sortent aussi du clavier.
  useLayoutEffect(() => {
    const element = strip.current!;
    const measure = () => {
      const all = [...element.children] as HTMLElement[];
      const under = all.filter((chip) => chip.offsetTop > all[0].offsetTop);
      for (const chip of all) chip.inert = under.includes(chip);
      setHidden(under.length);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, [openings, shown]);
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
  const chipOf = ({ key, side, name, left }: BacklogOpening) => (
    <Chip key={key} selected={key === chosen} here={key === shown} onClick={() => choose(key)} count={left}>
      <span role="img" aria-label={side === 'w' ? 'White' : 'Black'} title={side === 'w' ? 'White' : 'Black'} className="size-2.5 rounded-full" style={{ background: side === 'w' ? 'white' : 'black', boxShadow: `0 0 0 1px ${COLOURS.leafSoft}` }} />
      {name.replace(/ Defense$/, '')}
    </Chip>
  );
  // Celle du point d'abord : elle se voit toujours, où qu'elle soit dans la liste.
  const ordered = [...openings.filter(({ key }) => key === shown), ...openings.filter(({ key }) => key !== shown)];
  return (
    <div ref={box} className="relative flex min-w-0 flex-1 items-center gap-1.5">
      <Chip selected={!chosen} onClick={() => choose(null)} count={total}>
        All
      </Chip>
      <div
        ref={strip}
        role="group"
        aria-label="Openings left"
        className="flex h-9 min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-3 overflow-hidden"
      >
        {ordered.map(chipOf)}
      </div>
      {(hidden > 0 || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-label="All openings"
          title="All openings"
          onClick={() => setOpen(!open)}
          className="flex h-9 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-[13px] font-bold tabular-nums focus-visible:outline-2"
          style={open ? { background: COLOURS.leaf, color: COLOURS.cream } : { background: COLOURS.sand, color: COLOURS.leaf }}
        >
          {hidden > 0 && `+${hidden}`}
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
          </svg>
        </button>
      )}
      {/* Toutes d'un coup d'œil, par-dessus l'échiquier : rien ne bouge dessous. */}
      {open && (
        <div role="group" aria-label="All openings" className="absolute inset-x-0 top-full z-20 mt-2 flex max-h-[60vh] flex-wrap gap-2 overflow-y-auto rounded-2xl p-3" style={{ background: COLOURS.paper, boxShadow: '0 18px 40px -12px oklch(0.3 0.06 150 / 0.45)' }}>
          {openings.map(chipOf)}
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
      onClick={(event) => {
        onClick();
        // Cliquée à la souris, elle ne garde pas le clavier : Entrée passe au point suivant.
        if (event.detail) event.currentTarget.blur();
      }}
      className="flex h-9 max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 text-left text-[13px] font-bold leading-none focus-visible:outline-2 focus-visible:-outline-offset-2"
      style={selected ? { background: COLOURS.leaf, color: COLOURS.cream } : { background: COLOURS.sand, color: COLOURS.leaf, boxShadow: here ? `inset 0 0 0 1.5px ${COLOURS.leaf}` : undefined }}
    >
      {children}
      <span className="font-semibold tabular-nums opacity-70">{count}</span>
    </button>
  );
}
