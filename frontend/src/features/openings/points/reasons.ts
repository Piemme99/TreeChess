import type { Reason } from '../domain/lossReason';

/** Ce que dit chaque case. */
export const REASONS: Record<Reason, { title: string; text: string }> = {
  opening: { title: 'Opening mistake', text: 'It turned in the first 12 moves' },
  hanging: { title: 'Piece given away', text: 'They could take it at once' },
  tactic: { title: 'Caught by a tactic', text: 'Material lost within three moves' },
  mate: { title: 'Mate allowed', text: 'They had a forced mate' },
  clock: { title: 'Short on time', text: 'Under a tenth of your clock left' },
  other: { title: 'No clear reason', text: 'The position slipped away' },
};
