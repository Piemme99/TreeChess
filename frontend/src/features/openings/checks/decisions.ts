import { asksDecision, followGame } from '../domain/gameCheck';
import type { PlayedGame, Side } from '../domain/playedGame';
import type { Repertoire } from '../domain/repertoire';
import type { CheckedGame } from './checkedGame';

/** Les parties rejouées jusqu'à `day` inclus, dans l'ordre où elles ont été jouées, chacune contrôlée contre le répertoire de son jour. */
export function liveGames(
  games: readonly PlayedGame[],
  repertoireOn: (side: Side, day: string) => Repertoire,
  firstDay: string,
  day: string,
): CheckedGame[] {
  const lived = games
    .map((game, id) => ({ id, game }))
    .filter(({ game }) => game.playedAt > firstDay && game.playedAt <= day)
    .sort((a, b) => a.game.playedAt.localeCompare(b.game.playedAt))
    .map(({ id, game }) => ({ id, key: game.key ?? String(id), game, ...followGame(repertoireOn(game.side, game.playedAt), game) }));
  const asks = asksDecision(lived);
  return lived.map((checked, index) => ({ ...checked, asks: asks[index] }));
}

const isOpen = (checked: CheckedGame, ignored: ReadonlySet<string>) =>
  checked.check.kind !== 'followed' && !ignored.has(checked.key);

const deviation = ({ game, check }: CheckedGame) => (check.kind === 'followed' ? '' : `${game.side} ${check.position} ${check.played}`);

/**
 * Ce qui attend le joueur, la plus récente d'abord : les écarts qu'une partie du jour rejoue, avec les parties qui les
 * avaient déjà faits. Ce qu'un jour laisse sans décision ne s'accumule pas : il revient s'il se répète.
 */
export function gamesToDecide(lived: readonly CheckedGame[], ignored: ReadonlySet<string>, day: string): CheckedGame[] {
  const repeated = new Set(lived.filter((checked) => checked.game.playedAt === day && checked.asks && isOpen(checked, ignored)).map(deviation));
  return lived.filter((checked) => isOpen(checked, ignored) && repeated.has(deviation(checked))).reverse();
}

/**
 * Les parties écartées, par leur identité. Avant Chess.com, elles l'étaient par leur rang dans la liste ; des parties
 * Chess.com plus anciennes décaleraient ce rang, pas celui parmi les parties Lichess, seules importées jusque-là.
 */
export function ignoredKeys(stored: readonly (number | string)[], games: readonly PlayedGame[]): Set<string> {
  const lichess = games.filter((game) => game.key?.startsWith('lichess:'));
  return new Set(stored.map((entry) => (typeof entry === 'string' ? entry : (lichess[entry]?.key ?? String(entry)))));
}
