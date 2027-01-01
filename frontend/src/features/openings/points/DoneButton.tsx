import { COLOURS, tile } from '../workshop/theme';

/** Dire qu'une partie perdue est traitée, ou revenir dessus : son point sur Home se coche. */
export function DoneButton({ done, onChange, label = 'Mark as done' }: { done: boolean; onChange: (done: boolean) => void; label?: string }) {
  return (
    <button type="button" aria-pressed={done} onClick={() => onChange(!done)} className="min-h-11 rounded-full px-5 text-[15px] font-bold focus-visible:outline-2" style={{ ...tile(COLOURS.sand), color: COLOURS.leaf }}>
      {done ? '✓ Done · undo' : label}
    </button>
  );
}
