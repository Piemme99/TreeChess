import type { Reason } from '../domain/lossReason';
import type { IconName } from '../workshop/Icon';

/** Ce que dit chaque case : un picto et un nom ; le détail au survol. */
export const REASONS: Record<Reason, { title: string; detail: string; icon?: IconName }> = {
  opening: { title: 'Opening mistake', detail: 'Weak move in the first 12', icon: 'book' },
  hanging: { title: 'Piece given away', detail: 'They could take it at once', icon: 'pawn' },
  tactic: { title: 'Missed their threat', detail: 'Lost within three moves', icon: 'bolt' },
  mate: { title: 'Mate allowed', detail: 'They had a forced mate', icon: 'mate' },
  clock: { title: 'Short on time', detail: 'Under 10% of your clock left', icon: 'clock' },
  other: { title: 'Other', detail: 'The position slipped away' },
};
