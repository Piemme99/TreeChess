import { resolveOpening, type OpeningTable } from '../../../shared/utils/openings';
import { LEVEL_2000 } from '../domain/habits';
import { figurineLine } from '../domain/notation';
import { focusOf, WEEK_CONVERT } from '../domain/plan';
import { shownLine, type Priority } from '../domain/priorities';
import { formatPercent } from '../flame/format';
import { replayLine } from '../position/replay';
import type { PlanCopy } from './PlanCard';
import type { Diagnosis } from './useDiagnosis';

/** Ce que la carte du plan dit de son focus. */
export type FocusFigures = { kind: 'habit'; player: number; opponents: number } | { kind: 'opening'; priority: Priority };

/**
 * Les chiffres du focus, même quand il n'est plus un point faible : une habitude tenue jusqu'à son point d'étape, une
 * ouverture travaillée cette semaine.
 */
export function focusFigures(focus: string, diagnosis: Diagnosis, openings: readonly Priority[]): FocusFigures | null {
  if (focus === 'won-lost') {
    const { won } = diagnosis;
    if (!won || !won.player.reached || !won.opponents.reached) return null;
    return { kind: 'habit', player: won.player.lost / won.player.reached, opponents: won.opponents.lost / won.opponents.reached };
  }
  const priority = openings.find((line) => focusOf({ kind: 'opening', priority: line, per100: 0 }) === focus);
  return priority ? { kind: 'opening', priority } : null;
}

export function planCopy(focus: FocusFigures, table: OpeningTable | null, convertHref: string, workOn: (priority: Priority) => string): PlanCopy {
  if (focus.kind === 'habit') {
    const habit = focus;
    return {
      title: 'Convert your won positions',
      why: `You lose ${formatPercent(habit.player)} of them; players of your level ${formatPercent(habit.opponents)}, 2000+ ${formatPercent(LEVEL_2000.wonLost)}.`,
      rule: 'once winning, for 5 moves list their checks, captures and threats before yours. Trade pieces.',
      work: { label: `Convert ${WEEK_CONVERT} wins`, sub: '3 a day, from your own games', href: convertHref },
    };
  }
  const { priority } = focus;
  const name = openingName(table, shownLine(priority));
  return {
    title: `${name} as ${priority.side === 'w' ? 'White' : 'Black'}`,
    why: `You score ${formatPercent(priority.score)} on this line over ${priority.games} games, ${formatPercent(priority.average)} on average.`,
    work: { label: 'Work on this line', sub: 'prepare your answer in the tree', href: workOn(priority) },
  };
}

/** Le nom d'une ligne ; ses coups, le temps que la table des ouvertures charge. */
export const openingName = (table: OpeningTable | null, path: readonly string[]) => (table ? (resolveOpening(replayLine(path).fens, table)?.name ?? 'Unnamed line') : figurineLine(path));

/** Le nom d'un focus, plan en cours ou fini : l'habitude, ou l'ouverture et la couleur. */
export function focusName(focus: string, table: OpeningTable | null): string {
  if (focus === 'won-lost') return 'Convert your won positions';
  const [, side, path] = focus.split(':');
  return `${openingName(table, path.split(' '))} as ${side === 'w' ? 'White' : 'Black'}`;
}
