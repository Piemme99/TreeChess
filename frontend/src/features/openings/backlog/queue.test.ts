import { describe, expect, it } from 'vitest';
import { liveGames } from '../checks/decisions';
import type { CheckedGame } from '../checks/checkedGame';
import type { LostGame } from '../domain/lostGames';
import { recentGames } from '../domain/period';
import type { Priority } from '../domain/priorities';
import { positionKey, type Repertoire } from '../domain/repertoire';
import { openingTrees, weakOpenings } from '../domain/weakOpenings';
import { playedGamesFixture } from '../fixtures/playedGames';
import { replayLine } from '../position/replay';
import { REPLAY_FIRST_DAY, REPLAY_START, repertoiresOf } from '../replay/replaySetup';
import { answeredPlaces, backlogOf, currentOf, isSkipped, openSteps, stillAsked, type BacklogSources } from './queue';

const at = (line: string) => positionKey(replayLine(line.split(' ')).fens.at(-1)!);
const NOTHING: BacklogSources = { mistakes: [], steps: [], weak: [], gaps: [], stopped: [], answered: new Map(), games: { w: 400, b: 400 } };
const gap = (line: string, reach: number) => ({ side: 'w' as const, key: at(line), path: line.split(' '), reach });
const mistake = (line: string, key = 'lichess:a') => {
  const moves = line.split(' ');
  return { game: { key, side: 'w', moves, score: 0, playedAt: '2026-04-10' }, turn: { ply: moves.length - 1, before: 0.5, after: 0.38, stillHeld: false }, positions: [], reason: 'opening', wasWon: false } as unknown as LostGame;
};
const weak = (line: string, pointsToGain: number): Priority => ({ side: 'w', path: line.split(' '), games: 20, score: 0.3, average: 0.5, pointsToGain });
/** Une partie où les Blancs (le joueur) ou les Noirs quittent le répertoire au dernier coup. */
const off = (id: number, line: string, playedAt: string, { asks = true, kind = 'left' as 'left' | 'uncovered' } = {}): CheckedGame => {
  const moves = line.split(' ');
  return { id, key: String(id), game: { side: 'w', moves, score: 0, playedAt }, check: { kind, ply: moves.length - 1, played: moves.at(-1)!, planned: ['Nf3'], position: at(moves.slice(0, -1).join(' ')) }, answered: [], asks };
};

describe('backlog', () => {
  it('puts every kind of open point in one list, the one that costs the most points over 12 months first', () => {
    const steps = openSteps([off(1, 'e4 g6', '2026-04-01', { kind: 'uncovered', asks: false }), off(2, 'e4 g6', '2026-04-02', { kind: 'uncovered' })], new Set());
    const items = backlogOf({ ...NOTHING, steps, mistakes: [mistake('e4 c5 Qh5')], weak: [weak('e4 e5 Nf3', 4)], gaps: [gap('e4 d5', 0.1), gap('e4 b6', 0.005)] });

    expect(items.map((item) => item.kind === 'gap' ? item.line.join(' ') : item.kind)).toEqual(['weak', 'e4 d5', 'mistake', 'settle', 'e4 b6']);
  });

  it('asks once for a position raised twice: an opponent move met in games that is also a gap is one point, as heavy as the heaviest', () => {
    const steps = openSteps([off(1, 'e4 d5', '2026-04-01', { kind: 'uncovered' })], new Set());
    const items = backlogOf({ ...NOTHING, steps, gaps: [gap('e4 d5', 0.1)] });

    expect(items.map(({ kind }) => kind)).toEqual(['settle']);
    expect(items[0].points).toBeCloseTo(2);
  });

  it('keeps the point under the player\'s eyes when a heavier one arrives', () => {
    const before = backlogOf({ ...NOTHING, mistakes: [mistake('e4 c5 Qh5')] });
    const after = backlogOf({ ...NOTHING, mistakes: [mistake('e4 c5 Qh5')], gaps: [gap('e4 d5', 0.1)] });

    expect(currentOf(after, [before[0].id])?.kind).toBe('mistake');
  });

  it('comes back to a point whose answer is undone, and goes on to the heaviest left once it is settled', () => {
    const [first, second] = backlogOf({ ...NOTHING, gaps: [gap('e4 d5', 0.1), gap('e4 b6', 0.01)] });

    expect(currentOf([second], [first.id])).toBe(second);
    expect(currentOf([first, second], [first.id, second.id])).toBe(first);
  });

  it('a skipped point waits until a later game raises it again', () => {
    const point = (day: string) => backlogOf({ ...NOTHING, steps: openSteps([off(1, 'e4 e5 Qh5', day)], new Set()) })[0];
    const skipped = { [point('2026-04-01').place]: '2026-04-02' };

    expect(isSkipped(point('2026-04-01'), skipped)).toBe(true);
    expect(isSkipped(point('2026-04-03'), skipped)).toBe(false);
  });
});

describe('backlog, same position', () => {
  const reply = off(1, 'e4 d5', '2026-04-01', { kind: 'uncovered' });

  it('keeps the open point when another one arrives at its position', () => {
    const gaps = [gap('e4 d5', 0.1)];
    const [open] = backlogOf({ ...NOTHING, gaps });

    expect(backlogOf({ ...NOTHING, gaps, steps: openSteps([reply], new Set()) }, [open.id]).map(({ kind }) => kind)).toEqual(['gap']);
  });

  it('an opponent move not worth preparing does not come back as a gap', () => {
    const answered = answeredPlaces([reply], new Set(['1']), [], {});

    expect(backlogOf({ ...NOTHING, answered, gaps: [gap('e4 d5', 0.1)] })).toEqual([]);
  });

  it('a mistake dealt with does not come back as a lapse, unless a later game repeats it', () => {
    const answered = answeredPlaces([], new Set(), [mistake('e4 e5 Qh5')], { 'lichess:a': '2026-04-12' });
    const lapse = (day: string) => backlogOf({ ...NOTHING, answered, steps: openSteps([off(1, 'e4 e5 Qh5', day)], new Set()) });

    expect(lapse('2026-04-11')).toEqual([]);
    expect(lapse('2026-04-13')).toHaveLength(1);
  });

  it('a position answered asks again once the player has removed the move they answered with', () => {
    const answered = answeredPlaces([], new Set(), [mistake('e4 e5 Qh5')], { 'lichess:a': '2026-04-12' });

    expect(backlogOf({ ...NOTHING, answered, gaps: [gap('e4 e5', 0.1)] })).toHaveLength(1);
  });

  it('a repertoire move kept, then no longer played in later games, is asked about', () => {
    const answered = answeredPlaces([off(1, 'e4 e5 Qh5', '2026-04-01')], new Set(['1']), [], {});
    const stopped = (last: string) => [{ side: 'w' as const, position: at('e4 e5'), san: 'Nf3', path: ['e4', 'e5'], playedInstead: [], last }];

    expect(backlogOf({ ...NOTHING, answered, stopped: stopped('2026-04-01') })).toEqual([]);
    expect(backlogOf({ ...NOTHING, answered, stopped: stopped('2026-05-01') })).toHaveLength(1);
  });

  it('a skipped mistake comes back when a later game repeats the move', () => {
    const steps = openSteps([off(1, 'e4 e5 Qh5', '2026-05-02')], new Set());
    const [point] = backlogOf({ ...NOTHING, mistakes: [mistake('e4 e5 Qh5')], steps });

    expect(point.kind).toBe('mistake');
    expect(isSkipped(point, { [point.place]: '2026-04-20' })).toBe(false);
  });

  it('a lapse is still asked against the repertoire move left when the player removes the other one', () => {
    const [lapse] = openSteps([off(1, 'e4 e5 Qh5', '2026-04-01')], new Set());
    const step = { ...lapse, planned: ['f4', 'Nf3'], verdict: { best: 'f4', judgement: 'blunder' as const, cp: new Map([['f4', 300], ['Nf3', 40], ['Qh5', -20]]) } };
    const left = { side: 'w' as const, moves: new Map([[at('e4 e5'), [{ san: 'Nf3', addedAt: '2026-01-01' }]]]) } as unknown as Repertoire;

    expect(stillAsked([step], { w: left, b: left }, () => true)).toMatchObject([{ planned: ['Nf3'], verdict: { best: 'Nf3', judgement: 'inaccuracy' } }]);
  });

  it('asks nothing about a repertoire move the player has removed since', () => {
    const steps = openSteps([off(1, 'e4 e5 Qh5', '2026-04-01')], new Set());
    const playing = (san: string) => ({ side: 'w' as const, moves: new Map([[at('e4 e5'), [{ san, addedAt: '2026-01-01' }]]]) }) as unknown as Repertoire;
    const asked = (san: string) => stillAsked(steps, { w: playing(san), b: playing(san) }, () => true);

    expect(asked('Nf3')).toHaveLength(1);
    expect(asked('Nc3')).toEqual([]);
  });
});

describe('openSteps', () => {
  it('keeps what an earlier day left unsettled, but not a move met once nor a game set aside', () => {
    const lived = [off(1, 'e4 e5 Qh5', '2026-03-01', { asks: false }), off(2, 'e4 e5 Qh5', '2026-03-02'), off(3, 'e4 c5 Qh5', '2026-04-01', { asks: false }), off(4, 'e4 e6 Qh5', '2026-04-01')];

    expect(openSteps(lived, new Set(['4'])).map((step) => [step.path.join(' '), step.games.length])).toEqual([['e4 e5', 2]]);
  });

  it('closes a lapse the player has since corrected in a game', () => {
    const corrected: CheckedGame = { id: 9, key: '9', game: { side: 'w', moves: ['e4', 'e5', 'Nf3'], score: 1, playedAt: '2026-04-05' }, check: { kind: 'followed', plies: 3 }, answered: [at('e4 e5')], asks: false };

    expect(openSteps([off(1, 'e4 e5 Qh5', '2026-04-01'), corrected], new Set())).toEqual([]);
    expect(openSteps([corrected, off(1, 'e4 e5 Qh5', '2026-04-06')], new Set())).toHaveLength(1);
  });

  it('on the real games, the Morra comes first and the Ruy Lopez played 37 times off the repertoire leads what the games left open', () => {
    const day = playedGamesFixture.map((game) => game.playedAt).sort().at(-1)!;
    const repertoires = repertoiresOf(playedGamesFixture, REPLAY_START);
    const recent = recentGames(playedGamesFixture, day);
    const items = backlogOf({
      ...NOTHING,
      steps: openSteps(liveGames(playedGamesFixture, (side) => repertoires[side], REPLAY_FIRST_DAY, day), new Set()),
      weak: weakOpenings(openingTrees(playedGamesFixture, recent), [], playedGamesFixture).toWork,
    });

    expect(items[0]).toMatchObject({ kind: 'weak', side: 'w', line: ['e4', 'c5', 'd4'] });
    expect(items.find((item) => item.kind === 'settle')).toMatchObject({ line: ['e4', 'e5', 'Nf3', 'Nc6'], step: { played: 'Bb5', games: { length: 37 } } });
  });
});
