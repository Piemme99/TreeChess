import { lostChances } from '../domain/judgement';
import type { Side } from '../domain/playedGame';
import type { Candidate } from './useCandidates';

// En dessous, deux coups se valent : environ 0,3 pion dans une position égale.
const AS_GOOD = 0.03;
// Une habitude, pas un coup essayé une fois ou deux.
const HABIT = 3;
// Une habitude qui perd plus qu'elle ne gagne ne se conseille pas.
const PAYS = 0.5;

export interface Recommendation {
  san: string;
  /** Ce qui l'a fait passer devant les autres. */
  why: 'repertoire' | 'habit' | 'strong' | 'engine';
}

/**
 * Le coup à jouer quand plusieurs se valent, un seul, pour que le joueur n'ait rien à comparer. Ce qu'il connaît passe
 * devant ce que jouent les autres : son répertoire, puis son habitude si elle lui réussit, puis le coup le plus joué par les forts joueurs,
 * puis le moteur. `rows` : les coups que le moteur ne marque pas ; `avoid` : les coups qui ont posé la question.
 */
export function recommendedMove(rows: readonly Candidate[], side: Side, planned: ReadonlySet<string>, avoid: readonly string[] = []): Recommendation | undefined {
  const valued = rows.flatMap((row) => (row.cp === undefined || row.judgement ? [] : [{ ...row, cp: row.cp }]));
  if (!valued.length) return undefined;
  const forPlayer = (cp: number) => (side === 'w' ? cp : -cp);
  const best = valued.reduce((top, row) => (forPlayer(row.cp) > forPlayer(top.cp) ? row : top));
  const open = valued.filter((row) => !avoid.includes(row.san));
  const most = (why: Recommendation['why'], among: typeof open, count: (row: (typeof open)[number]) => number): Recommendation | undefined =>
    among.length ? { san: among.reduce((top, row) => (count(row) > count(top) ? row : top)).san, why } : undefined;

  const close = open.filter((row) => lostChances(best.cp, row.cp, side) <= AS_GOOD);
  return (
    most('repertoire', open.filter((row) => planned.has(row.san)), (row) => row.mine) ??
    most('habit', close.filter((row) => row.mine >= HABIT && (row.mineScore ?? 0) >= PAYS), (row) => row.mine) ??
    most('strong', close.filter((row) => row.share !== undefined), (row) => row.share!) ??
    most('engine', close, (row) => forPlayer(row.cp))
  );
}
