import { flushSync } from 'react-dom';
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { COLOURS } from '../workshop/theme';
import { TREE_MIN } from './split';
import { useElementSize } from './usePanZoom';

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
  const { width } = useElementSize(panel);
  // L'écart entre le pointeur et le bord de l'arbre : la poignée se prend n'importe où sans que l'arbre saute.
  const grab = useRef({ x: 0, offset: 0, moved: false });
  const drag = (event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !panel.current) return;
    if (!grab.current.moved && Math.abs(event.clientX - grab.current.x) < 4) return;
    grab.current.moved = true;
    const next = Math.max(TREE_MIN, Math.round(event.clientX - grab.current.offset - panel.current.getBoundingClientRect().left));
    // Rendu tout de suite : au relâchement, la largeur affichée est celle du dernier mouvement.
    flushSync(() => onWidth(next));
  };
  // Tirée au-delà de la place, la largeur gardée est celle qu'on voit, pas celle du pointeur.
  const release = () => {
    if (grab.current.moved && panel.current) onWidth(panel.current.offsetWidth);
    grab.current.moved = false;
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
      {/* Un seul bouton, ouvert ou replié : le focus y reste. */}
      <div className="flex shrink-0 items-center gap-1.5">
        <PanelToggle edge="left" label="Tree" open={open} onToggle={onToggle} />
        {open && (
          <h2 className="text-[13px] font-bold" style={{ color: COLOURS.leafSoft }}>
            Tree
          </h2>
        )}
      </div>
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
          aria-valuemin={TREE_MIN}
          aria-valuemax={window.innerWidth}
          aria-valuenow={Math.round(width)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            grab.current = { x: event.clientX, offset: event.clientX - (panel.current?.getBoundingClientRect().right ?? event.clientX), moved: false };
          }}
          onPointerMove={drag}
          onLostPointerCapture={release}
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
