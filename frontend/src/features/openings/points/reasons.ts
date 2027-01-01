import type { Reason } from '../domain/lossReason';

/** Ce que dit chaque case. */
export const REASONS: Record<Reason, { title: string; text: string }> = {
  opening: { title: 'Opening mistake', text: 'A weak move in the first 12, no blunder' },
  hanging: { title: 'Piece given away', text: 'They could take it at once' },
  tactic: { title: 'Missed their threat', text: 'Material or the game lost within three moves' },
  mate: { title: 'Mate allowed', text: 'They had a forced mate' },
  clock: { title: 'Short on time', text: 'Under a tenth of your clock left' },
  other: { title: 'Other', text: 'The position slipped away' },
};
