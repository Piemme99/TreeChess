import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { resolveOpening } from '../../../shared/utils/openings';

/** Le nom de la position au bout de `fens` ; vide tant que la table charge, plutôt qu'un « Unnamed line » qui se corrige. */
export function useOpeningLabel(fens: string[]): string {
  const table = useOpeningTable();
  if (fens.length <= 1) return 'Starting position';
  if (!table) return '\u00a0';
  return resolveOpening(fens, table)?.name ?? 'Unnamed line';
}
