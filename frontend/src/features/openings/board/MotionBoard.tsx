import { useMemo, useState, type CSSProperties } from 'react';
import { PIECE_SVG } from '../../../shared/components/Board/pieceSvg';
import { isSingleMove, placeLine, squareCoords, type PlacedPiece } from './pieces';

export type SquareMark = 'from' | 'to' | null;

interface MotionBoardProps {
  path: readonly string[];
  flipped: boolean;
  squareStyle: (light: boolean, mark: SquareMark) => CSSProperties;
  pieceStyle?: CSSProperties;
  className?: string;
}

/** Ce qui vient de quitter l'échiquier et s'efface : la pièce prise, ou l'ancienne position entière après un saut. */
interface Leaving {
  pieces: readonly PlacedPiece[];
  flipped: boolean;
}

/**
 * Un échiquier dont les pièces glissent d'une position à l'autre, en CSS : une transition part toujours de la case où la
 * pièce se trouve. Avec framer-motion, un coup rejouait parfois l'animation du coup d'avant (vu par PMG).
 */
export function MotionBoard({ path, flipped, squareStyle, pieceStyle, className }: MotionBoardProps) {
  const { pieces, lastMove } = useMemo(() => placeLine(path), [path]);
  // Un saut (autre ligne, changement de côté) passe en fondu enchaîné au lieu de faire traverser
  // le plateau à toutes les pièces : chaque saut ouvre une nouvelle scène.
  const [shown, setShown] = useState<{ path: readonly string[]; flipped: boolean; pieces: readonly PlacedPiece[]; scene: number; step: number; leaving: Leaving | null }>({ path, flipped, pieces, scene: 0, step: 0, leaving: null });
  if (shown.flipped !== flipped || shown.path.join(' ') !== path.join(' ')) {
    const glide = shown.flipped === flipped && isSingleMove(shown.path, path);
    const kept = new Set(pieces.map(({ id }) => id));
    setShown({
      path,
      flipped,
      pieces,
      scene: glide ? shown.scene : shown.scene + 1,
      step: shown.step + 1,
      leaving: { pieces: glide ? shown.pieces.filter(({ id }) => !kept.has(id)) : shown.pieces, flipped: shown.flipped },
    });
  }
  const from = lastMove && squareCoords(lastMove.from);
  const to = lastMove && squareCoords(lastMove.to);

  const squares = [];
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const mark: SquareMark =
        from && from.file === file && from.rank === rank ? 'from' : to && to.file === file && to.rank === rank ? 'to' : null;
      // Le surlignage change d'un coup : en fondu, celui du coup d'avant traînait derrière la pièce.
      squares.push(<div key={`${file}${rank}`} className="absolute" style={{ ...placeOf({ file, rank }, flipped), ...squareStyle((file + rank) % 2 === 1, mark) }} />);
    }
  }
  // Dans un ordre qui ne dépend pas de la position : déplacer un nœud dans la page couperait sa transition.
  const ordered = useMemo(() => [...pieces].sort((a, b) => (a.id < b.id ? -1 : 1)), [pieces]);

  return (
    // `isolate` : la pièce qui bouge passe au-dessus des autres, jamais au-dessus des flèches.
    <div className={`relative isolate aspect-square w-full ${className ?? ''}`}>
      {squares}
      {shown.leaving && (
        <div key={`leaving ${shown.step}`} aria-hidden="true" className="board-leave absolute inset-0">
          {shown.leaving.pieces.map((piece) => (
            <Piece key={piece.id} piece={piece} flipped={shown.leaving!.flipped} style={pieceStyle} />
          ))}
        </div>
      )}
      <div key={`scene ${shown.scene}`} className={`absolute inset-0 ${shown.scene > 0 ? 'board-enter' : ''}`}>
        {ordered.map((piece) => (
          <Piece key={piece.id} piece={piece} flipped={flipped} style={pieceStyle} moving={to?.file === piece.file && to.rank === piece.rank} />
        ))}
      </div>
    </div>
  );
}

const placeOf = ({ file, rank }: { file: number; rank: number }, flipped: boolean): CSSProperties => ({
  left: `${(flipped ? 7 - file : file) * 12.5}%`,
  top: `${(flipped ? rank : 7 - rank) * 12.5}%`,
  width: '12.5%',
  height: '12.5%',
});

function Piece({ piece, flipped, style, moving = false }: { piece: PlacedPiece; flipped: boolean; style?: CSSProperties; moving?: boolean }) {
  return <svg viewBox="0 0 45 45" className="board-piece absolute" style={{ ...placeOf(piece, flipped), ...style, zIndex: moving ? 1 : undefined }} dangerouslySetInnerHTML={{ __html: PIECE_SVG[piece.code] }} />;
}
