import type { CheckedGame } from '../checks/checkedGame';
import type { AddedMove } from '../domain/addition';
import type { Judgement } from '../domain/judgement';
import type { PlayedGame, Side } from '../domain/playedGame';
import type { Deviation } from '../checks/useBuilder';
import type { StepVerdict } from './verdict';

/** Une étape de la séance : une position que des parties ont quittée de la même façon. */
export interface SessionStep {
  key: string;
  side: Side;
  kind: Deviation['kind'];
  /** Les coups jusqu'à la position, pris dans la partie la plus récente. */
  path: readonly string[];
  played: string;
  planned: readonly string[];
  /** La plus récente d'abord. */
  games: readonly (CheckedGame & { check: Deviation })[];
  /** L'avis du moteur sur un écart du joueur, quand il est arrivé. */
  verdict?: StepVerdict;
}

const isDeviation = (checked: CheckedGame): checked is CheckedGame & { check: Deviation } => checked.check.kind !== 'followed';

/** Les parties à trancher, regroupées par position et par coup ; la plus fréquente d'abord, puis la plus récente. */
export function sessionSteps(toDecide: readonly CheckedGame[]): SessionStep[] {
  const steps = new Map<string, SessionStep>();
  const recentFirst = [...toDecide].filter(isDeviation).sort((a, b) => b.game.playedAt.localeCompare(a.game.playedAt) || b.id - a.id);
  for (const checked of recentFirst) {
    const { game, check } = checked;
    const key = `${game.side} ${check.position} ${check.played}`;
    const known = steps.get(key);
    if (known) {
      steps.set(key, { ...known, games: [...known.games, checked] });
      continue;
    }
    steps.set(key, {
      key,
      side: game.side,
      kind: check.kind,
      path: game.moves.slice(0, check.ply),
      played: check.played,
      planned: check.planned,
      games: [checked],
    });
  }
  return [...steps.values()].sort(
    (a, b) => b.games.length - a.games.length || b.games[0].game.playedAt.localeCompare(a.games[0].game.playedAt),
  );
}

/** Une ligne ajoutée règle l'étape quand le coup qui a quitté le répertoire y entre ; une réponse ailleurs la laisse à trancher. */
export const settledBy = (step: Pick<SessionStep, 'side' | 'played' | 'games'>, side: Side, moves: readonly AddedMove[]) =>
  step.side === side && moves.some((move) => move.san === step.played && move.position === step.games[0].check.position);

/** Ce que vaut le coup que le joueur retrouve sur une position qu'il a quittée : n'importe quel coup du répertoire est juste. */
export type RecallVerdict = 'right' | 'again' | 'other';

export const recallOf = (step: Pick<SessionStep, 'played' | 'planned'>, san: string): RecallVerdict =>
  step.planned.includes(san) ? 'right' : san === step.played ? 'again' : 'other';

/** Ce que Check demande à la fois : après une journée de blitz, tout trancher décourage d'y revenir. */
export const SETTLE_AT_ONCE = 5;

const SEVERITY: Record<Judgement, number> = { inaccuracy: 1, mistake: 2, blunder: 3 };
const severity = (step: SessionStep) => (step.verdict?.judgement ? SEVERITY[step.verdict.judgement] : 0);

/**
 * Les décisions à trancher maintenant, les plus lourdes d'abord : répétée dans le plus de parties, puis la plus coûteuse
 * selon le moteur, puis sur la ligne la plus jouée dans `recent`. Les autres attendent qu'une place se libère.
 */
export function settleFirst(steps: readonly SessionStep[], recent: readonly PlayedGame[]): SessionStep[] {
  const met = (step: SessionStep) => recent.filter((game) => game.side === step.side && step.path.every((san, ply) => game.moves[ply] === san)).length;
  return steps
    .map((step) => ({ step, met: met(step) }))
    .sort((a, b) => b.step.games.length - a.step.games.length || severity(b.step) - severity(a.step) || b.met - a.met)
    .slice(0, SETTLE_AT_ONCE)
    .map(({ step }) => step);
}

/** La file de Check : le camp regardé d'abord, puis l'autre ; les coups joués sur une même position l'un après l'autre. */
export function checkQueue(steps: readonly SessionStep[], side: Side): SessionStep[] {
  // Changer de camp à chaque étape ferait tout redessiner ; changer de position, rejouer l'échiquier.
  const bySide = [...steps.filter((step) => step.side === side), ...steps.filter((step) => step.side !== side)];
  const at = (step: SessionStep) => `${step.side} ${step.games[0].check.position}`;
  return bySide.filter((step, index) => bySide.findIndex((other) => at(other) === at(step)) === index).flatMap((first) => bySide.filter((step) => at(step) === at(first)));
}
