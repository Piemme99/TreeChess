import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { MARK } from '../workshop/theme';
import { ArrowShape } from './ArrowShape';
import { squareAt, toggleMark, type Mark } from './marks';
import { squareCentre } from './pieces';

interface MarkableBoardProps {
  path: readonly string[];
  flipped: boolean;
  /** La place des 64 cases dans le cadre. */
  squares: string;
  className?: string;
  children: ReactNode;
}

const NO_MARKS: readonly Mark[] = [];

// Windows ouvre le menu du navigateur au relâchement, parfois hors de l'échiquier : il reste fermé jusqu'à l'appui suivant.
function keepMenuShut() {
  const next = new AbortController();
  window.addEventListener('contextmenu', (event) => event.preventDefault(), { signal: next.signal });
  window.addEventListener('pointerdown', () => next.abort(), { capture: true, signal: next.signal });
}

/**
 * Les dessins du joueur, comme sur Lichess : clic droit pour entourer une case, clic droit glissé pour une flèche, le
 * même geste pour effacer. Un clic gauche ou un changement de position efface tout.
 */
export function MarkableBoard({ path, flipped, squares, className = '', children }: MarkableBoardProps) {
  const layer = useRef<SVGSVGElement>(null);
  const position = path.join(' ');
  const [shownFor, setShownFor] = useState(position);
  const [marks, setMarks] = useState(NO_MARKS);
  const [drawing, setDrawing] = useState<{ from: string; to: string | null } | null>(null);
  if (shownFor !== position) {
    setShownFor(position);
    setMarks(NO_MARKS);
    setDrawing(null);
  }

  const under = (event: PointerEvent) => {
    const { left, top, width, height } = layer.current!.getBoundingClientRect();
    return squareAt((event.clientX - left) / width, (event.clientY - top) / height, flipped);
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 0) setMarks(NO_MARKS);
    const from = event.button === 2 ? under(event) : null;
    if (!from) return;
    // La flèche suit le pointeur même sorti de l'échiquier : relâchée dehors, elle est abandonnée.
    event.currentTarget.setPointerCapture(event.pointerId);
    keepMenuShut();
    setDrawing({ from, to: from });
  };
  const move = (event: PointerEvent) => {
    if (!drawing) return;
    // Un autre bouton pressé en chemin abandonne le dessin.
    if (event.buttons !== 2) {
      setDrawing(null);
      return;
    }
    const to = under(event);
    if (to !== drawing.to) setDrawing({ from: drawing.from, to });
  };
  const release = (event: PointerEvent) => {
    if (!drawing) return;
    const to = under(event);
    if (to) setMarks(toggleMark(marks, { from: drawing.from, to }));
    setDrawing(null);
  };

  const pending = drawing?.to ? { from: drawing.from, to: drawing.to } : null;
  return (
    <div
      className={`relative ${className}`}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={() => setDrawing(null)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
      <svg ref={layer} viewBox="0 0 8 8" className={`pointer-events-none absolute z-[1] ${squares}`} aria-hidden="true">
        {marks.map((mark) => (
          <MarkShape key={`${mark.from}${mark.to}`} mark={mark} flipped={flipped} />
        ))}
        {pending && <MarkShape mark={pending} flipped={flipped} pending />}
      </svg>
    </div>
  );
}

function MarkShape({ mark: { from, to }, flipped, pending = false }: { mark: Mark; flipped: boolean; pending?: boolean }) {
  const opacity = pending ? 0.5 : 0.8;
  if (from !== to) return <ArrowShape from={from} to={to} flipped={flipped} width={0.16} ink={MARK} opacity={opacity} />;
  const { x, y } = squareCentre(from, flipped);
  return <circle cx={x} cy={y} r={0.46} fill="none" stroke={MARK} strokeWidth={0.07} opacity={opacity} />;
}
