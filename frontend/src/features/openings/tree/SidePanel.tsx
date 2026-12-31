import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { COLOURS } from '../workshop/theme';
import { TREE_MIN } from './split';

interface PanelToggleProps {
  edge: 'left' | 'right';
  label: string;
  open: boolean;
  onToggle: () => void;
}

/** Le bouton d'un volet, dans son coin extérieur : au même endroit, ouvert ou replié. */
export function PanelToggle({ edge, label, open, onToggle }: PanelToggleProps) {
  const action = `${open ? 'Hide' : 'Show'} the ${label.toLowerCase()}`;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={action}
      title={action}
      className={`flex shrink-0 rounded-xl text-[13px] font-bold focus-visible:outline-2 ${open ? 'size-8 items-center justify-center' : 'h-[var(--pane)] w-10 flex-col items-center gap-3 pt-2'}`}
      style={open ? { color: COLOURS.leafSoft } : { background: COLOURS.sand, color: COLOURS.leaf }}
    >
      <svg viewBox="0 0 20 16" className="h-4 w-5 shrink-0" aria-hidden="true">
        <rect x="1" y="1" width="18" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <rect x={edge === 'left' ? 3 : 12} y="3" width="5" height="10" rx="1.5" fill="currentColor" opacity={open ? 1 : 0.35} />
      </svg>
      {!open && <span className="[writing-mode:vertical-rl]">{label}</span>}
    </button>
  );
}

/**
 * Le volet de l'arbre, contre le bord gauche. Son bord droit se tire pour l'élargir ; double-cliqué, il reprend sa largeur
 * d'origine. Replié, l'arbre reste monté : ses branches ouvertes sont encore là quand il revient.
 */
export function TreePanel({ open, onToggle, onWidth, children }: { open: boolean; onToggle: () => void; onWidth: (width: number | undefined) => void; children: ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  const toggle = <PanelToggle edge="left" label="Tree" open={open} onToggle={onToggle} />;
  const drag = (event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !panel.current) return;
    onWidth(Math.max(TREE_MIN, Math.round(event.clientX - panel.current.getBoundingClientRect().left)));
  };
  const nudge = (event: KeyboardEvent) => {
    if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || !panel.current) return;
    event.preventDefault();
    // Les mêmes flèches parcourent l'arbre : ici, elles ne règlent que la largeur.
    event.stopPropagation();
    onWidth(Math.max(TREE_MIN, Math.round(panel.current.offsetWidth + (event.key === 'ArrowRight' ? 24 : -24))));
  };
  return (
    <section ref={panel} aria-label="Repertoire tree" className="relative flex h-[var(--pane)] min-w-0 flex-col gap-1">
      {open ? (
        <div className="flex shrink-0 items-center gap-1.5">
          {toggle}
          <h2 className="text-[13px] font-bold" style={{ color: COLOURS.leafSoft }}>
            Tree
          </h2>
        </div>
      ) : (
        toggle
      )}
      <div className="min-h-0 flex-1" hidden={!open}>
        {children}
      </div>
      {open && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Width of the tree"
          title="Drag to resize, double-click to reset"
          tabIndex={0}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={drag}
          onDoubleClick={() => onWidth(undefined)}
          onKeyDown={nudge}
          className="group absolute inset-y-0 -right-5 flex w-5 cursor-col-resize touch-none items-center justify-center rounded focus-visible:outline-2"
        >
          <span className="h-12 w-1 rounded-full opacity-60 group-hover:opacity-100" style={{ background: COLOURS.leafSoft }} />
        </div>
      )}
    </section>
  );
}
