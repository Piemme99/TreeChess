import { useMemo } from 'react';
import { WorkshopBoard } from '../board/WorkshopBoard';
import type { Tone } from '../flame/tone';
import { ARROW, type ArrowKind } from '../workshop/theme';
import { ArrowShape } from './ArrowShape';
import { arrowSquares, INK } from './arrowTone';
import { MarkableBoard } from './MarkableBoard';

/** Une flèche porte un sens (répertoire, moteur…) ou, pour les coups comptés, le ton de leur score. */
export type BoardArrow = { san: string; /** Part des parties, pour l'épaisseur. */ share: number; emphasis?: boolean; /** Le coup qui vient d'être joué, pas un coup à jouer. */ played?: boolean } & (
  | { kind: ArrowKind }
  | { tone: Tone }
);

const inkOf = (arrow: BoardArrow) => ('kind' in arrow ? ARROW[arrow.kind].colour : INK[arrow.tone]);
// Les sens tranchés se voient toujours pleinement ; seuls les coups comptés ou neutres s'estompent hors de la ligne.
const emphasised = (arrow: BoardArrow) => arrow.emphasis ?? ('kind' in arrow && arrow.kind !== 'neutral');

export function ArrowBoard({ path, flipped, arrows = [] }: { path: readonly string[]; flipped: boolean; arrows?: BoardArrow[] }) {
  return (
    <MarkableBoard path={path} flipped={flipped} squares="inset-2.5">
      <WorkshopBoard path={path} flipped={flipped} />
      <ArrowLayer path={path} flipped={flipped} arrows={arrows} className="absolute inset-2.5" />
    </MarkableBoard>
  );
}

/** Les flèches seules, à poser sur un échiquier de la même taille. */
export function ArrowLayer({ path, flipped, arrows, className }: { path: readonly string[]; flipped: boolean; arrows: BoardArrow[]; className?: string }) {
  const squares = useMemo(() => arrows.map((arrow) => arrowSquares(arrow.played ? path.slice(0, -1) : path, [arrow.san])[0]), [path, arrows]);

  return (
    <svg viewBox="0 0 8 8" className={`pointer-events-none ${className ?? ''}`} aria-hidden="true">
      {arrows
        .map((arrow, index) => ({ arrow, ...squares[index] }))
        .sort((a, b) => b.arrow.share - a.arrow.share)
        .map(({ arrow, from, to }) => (
          <ArrowShape
            key={`${arrow.played ? 'played' : 'next'} ${arrow.san}`}
            from={from}
            to={to}
            flipped={flipped}
            // Assez d'écart pour qu'un coup joué quatre fois plus souvent se voie d'un coup d'œil.
            width={0.08 + 0.12 * Math.sqrt(arrow.share)}
            ink={inkOf(arrow)}
            opacity={emphasised(arrow) ? 0.8 : 0.62}
          />
        ))}
    </svg>
  );
}
