import { squareCentre } from './pieces';

interface ArrowShapeProps {
  from: string;
  to: string;
  flipped: boolean;
  /** L'épaisseur du trait, en cases. */
  width: number;
  ink: string;
  opacity: number;
}

/** Une flèche d'une case à une autre, dans un SVG de 8 × 8. */
export function ArrowShape({ from, to, flipped, width, ink, opacity }: ArrowShapeProps) {
  const a = squareCentre(from, flipped);
  const b = squareCentre(to, flipped);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const head = width * 3;
  const tipX = b.x - ux * 0.1;
  const tipY = b.y - uy * 0.1;
  const baseX = tipX - ux * head;
  const baseY = tipY - uy * head;
  const points = `${tipX},${tipY} ${baseX - uy * width * 2},${baseY + ux * width * 2} ${baseX + uy * width * 2},${baseY - ux * width * 2}`;
  // Transparence portée par le groupe, comme sur Lichess : le trait et la pointe se fondent
  // en une seule forme et la pièce reste visible à travers.
  return (
    <g opacity={opacity}>
      <line x1={a.x} y1={a.y} x2={baseX + ux * 0.02} y2={baseY + uy * 0.02} stroke={ink} strokeWidth={width} strokeLinecap="round" />
      <polygon points={points} fill={ink} />
    </g>
  );
}
