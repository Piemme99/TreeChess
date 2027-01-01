import { resolveOpening, type OpeningTable } from '../../../shared/utils/openings';
import { figurineLine } from '../domain/notation';
import { replayLine } from '../position/replay';

/** Le nom d'une ligne ; ses coups, le temps que la table des ouvertures charge. */
export const openingName = (table: OpeningTable | null, path: readonly string[]) => (table ? (resolveOpening(replayLine(path).fens, table)?.name ?? 'Unnamed line') : figurineLine(path));
