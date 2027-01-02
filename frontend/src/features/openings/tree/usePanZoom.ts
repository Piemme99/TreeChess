import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { framed, type Box, type Size, type Wanted } from './framing';

export interface Transform {
  x: number;
  y: number;
  k: number;
  /** Un recadrage demandé glisse ; le glisser et la molette suivent le pointeur sans délai. */
  animate?: boolean;
}

const MIN = 0.3;
const MAX = 2.5;
/** La bande du bas où se posent la légende et les commandes : rien d'utile ne doit y finir. */
export const BOTTOM_BAR = 44;

export function useElementSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** Glisser pour déplacer, molette pour zoomer autour du pointeur ; un clic qui a glissé n'est pas un clic. */
export function usePanZoom(ref: RefObject<HTMLElement | null>, bar = BOTTOM_BAR) {
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const px = event.clientX - box.left;
      const py = event.clientY - box.top;
      setTransform((current) => {
        const k = Math.min(MAX, Math.max(MIN, current.k * Math.exp(-event.deltaY * 0.0018)));
        const f = k / current.k;
        return { k, x: px - (px - current.x) * f, y: py - (py - current.y) * f, animate: false };
      });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [ref]);

  const onPointerDown = useCallback((event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    dragged.current = false;
  }, []);

  // La capture n'arrive qu'une fois le glissement avéré : capturée au pointerdown, elle retargète le clic vers le SVG.
  const onPointerMove = useCallback((event: ReactPointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 4) return;
    if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId);
    start.moved = true;
    dragged.current = true;
    drag.current = { x: event.clientX, y: event.clientY, moved: true };
    setTransform((current) => ({ ...current, x: current.x + dx, y: current.y + dy, animate: false }));
  }, []);

  const onPointerUp = useCallback(() => {
    drag.current = null;
    // Une fois passé le clic qui suit le glissement, qu'il fallait ignorer : sans ça, le survol restait muet.
    setTimeout(() => {
      if (!drag.current) dragged.current = false;
    });
  }, []);

  const reveal = useCallback((wanted: Wanted, size: Size, floor: number) => {
    if (!size.width || !size.height) return;
    // À l'image suivante : un décalage de `hold` du même rendu doit être posé avant que le glissement n'en parte.
    requestAnimationFrame(() => setTransform((current) => ({ ...framed(current, wanted, size, bar, floor), animate: true })));
  }, [bar]);

  /** La carte s'est redessinée : on la décale d'autant, sans glisser, pour que le nœud suivi reste où il était. */
  const hold = useCallback((dx: number, dy: number) => {
    setTransform((current) => ({ ...current, x: current.x - dx * current.k, y: current.y - dy * current.k, animate: false }));
  }, []);

  // Autour de la sélection quand il y en a une : zoomer ne doit pas la faire sortir du cadre.
  const zoomBy = useCallback((factor: number, size: Size, around?: { x: number; y: number }) => {
    setTransform((current) => {
      const k = Math.min(MAX, Math.max(MIN, current.k * factor));
      const f = k / current.k;
      const px = around?.x ?? size.width / 2;
      const py = around?.y ?? size.height / 2;
      return { k, x: px - (px - current.x) * f, y: py - (py - current.y) * f, animate: true };
    });
  }, []);

  // Au-dessous de `floor`, les étiquettes ne se lisent plus : on garde l'échelle et on cale la carte à gauche, sur le départ.
  const fit = useCallback((bounds: Box, size: Size, floor = 0.8) => {
    if (!size.width || !size.height) return;
    const height = size.height - bar;
    const k = Math.min(1, Math.max(Math.min((size.width - 16) / bounds.width, height / bounds.height), floor));
    setTransform({ k, x: -bounds.x * k + 8, y: (height - bounds.height * k) / 2 - bounds.y * k, animate: true });
  }, [bar]);

  return { transform, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }, dragged, reveal, hold, zoomBy, fit, setTransform };
}
