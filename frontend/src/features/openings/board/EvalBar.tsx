import { motion } from 'framer-motion';
import { useState, type ReactNode } from 'react';
import type { Evaluation } from '../domain/diagnosis';
import { readEvalBar } from '../domain/evalBar';
import { BOARD } from '../workshop/theme';

// Le blanc et le noir de la barre, ceux des pièces : la barre se lit en camps, pas aux couleurs du plateau.
const WHITE = 'oklch(0.97 0.012 85)';
const BLACK = 'oklch(0.27 0.02 60)';
const FILL = { type: 'tween', duration: 0.45, ease: [0.22, 1, 0.36, 1] } as const;

interface EvalBarProps {
  /** La position montrée ; absente tant que le moteur cherche. */
  evaluation: Evaluation | undefined;
  /** Les Noirs en bas : la barre se retourne avec l'échiquier. */
  flipped: boolean;
  /** Stockfish ne tourne pas ici : une position que le nuage Lichess ne connaît pas n'aura pas d'évaluation. */
  blind: boolean;
}

/**
 * La barre d'évaluation, verticale à gauche de l'échiquier comme sur Lichess et Chess.com. En attendant le moteur,
 * elle garde la dernière position connue, estompée, plutôt que de retomber à l'égalité à chaque coup.
 */
export function EvalBar({ evaluation, flipped, blind }: EvalBarProps) {
  const [last, setLast] = useState(evaluation);
  if (evaluation && evaluation !== last) setLast(evaluation);
  // Sans moteur, rien ne viendra : la barre revient au neutre plutôt que de garder une valeur qui n'est plus la bonne.
  const shown = evaluation ?? (blind ? undefined : last);
  const reading = shown ? readEvalBar(shown) : null;
  const white = reading?.white ?? 0.5;
  // Le chiffre au bout du camp qui mène : en bas si c'est le camp du bas.
  const atBottom = reading && (reading.ahead === 'w') !== flipped;
  return (
    <div
      role="img"
      aria-label={reading ? `Engine: ${reading.ahead === 'w' ? 'White' : 'Black'} ${reading.label}` : blind ? 'Engine: no evaluation' : 'Engine: looking'}
      title={reading ? undefined : blind ? 'No evaluation for this position' : 'The engine is looking…'}
      className="w-[22px] shrink-0 rounded-[10px] p-[3px] sm:w-7 sm:rounded-[12px] sm:p-1"
      style={{ background: BOARD.frame, boxShadow: '0 18px 40px -12px oklch(0.3 0.06 150 / 0.45), inset 0 1px 0 oklch(1 0 0 / 0.2)' }}
    >
      <div className="relative h-full overflow-hidden rounded-[7px] transition-opacity duration-300" style={{ background: BLACK, opacity: evaluation ? 1 : 0.6 }}>
        <motion.div
          className={`absolute inset-x-0 ${flipped ? 'top-0' : 'bottom-0'}`}
          style={{ background: WHITE }}
          initial={false}
          animate={{ height: `${white * 100}%` }}
          transition={FILL}
        />
        <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2" style={{ background: 'oklch(0.6 0.03 70 / 0.7)' }} />
        {reading && (
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 text-center text-[8px] font-extrabold leading-none tabular-nums tracking-[-0.04em] sm:text-[10px] ${atBottom ? 'bottom-1' : 'top-1'}`}
            style={{ color: reading.ahead === 'w' ? BLACK : WHITE }}
          >
            {reading.label}
          </span>
        )}
      </div>
    </div>
  );
}

/** L'échiquier et sa barre, à la même hauteur. */
export function WithEvalBar({ evaluation, flipped, blind, children }: EvalBarProps & { children: ReactNode }) {
  return (
    <div className="flex items-stretch gap-1.5 sm:gap-2">
      <EvalBar evaluation={evaluation} flipped={flipped} blind={blind} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
