import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { draftLines, draftMoves, draftStart, playedLine, takeBack, withAdditions, type DraftMove } from './addition';
import type { PlayedGame } from './playedGame';
import { createRepertoire, repertoireMovesAt } from './repertoire';

const fenAfter = (moves: string) => {
  const chess = new Chess();
  for (const san of moves.split(' ').filter(Boolean)) chess.move(san);
  return chess.fen();
};

const move = (line: string, source: DraftMove['source'] = 'level'): DraftMove => ({ path: line.split(' '), source });

// 1.d4 ♘f6 joué par le joueur, puis 2.c4 e6 et, en revenant en arrière, 2.♘f3 g6.
const draft = [move('d4 Nf6', 'habit'), move('d4 Nf6 c4'), move('d4 Nf6 c4 e6'), move('d4 Nf6 Nf3'), move('d4 Nf6 Nf3 g6')];

describe('draftLines', () => {
  it('lists each line the player built, to its last move', () => {
    expect(draftLines(draft).map((line) => line.join(' '))).toEqual(['d4 Nf6 c4 e6', 'd4 Nf6 Nf3 g6']);
  });
});

describe('withAdditions', () => {
  const habits: PlayedGame[] = Array.from({ length: 10 }, () => ({ side: 'b', moves: ['d4', 'd5'], score: 1, playedAt: '2025-06-01' }));
  const repertoire = createRepertoire(habits, 'b', '2026-01-01');

  it('adds the moves the player played next to the ones already there, dated the day of the decision', () => {
    const grown = withAdditions(repertoire, [{ side: 'b', addedAt: '2026-01-04', moves: draftMoves(draft) }]);

    expect(repertoireMovesAt(grown, fenAfter('d4')).map((added) => added.san)).toEqual(['d5', 'Nf6']);
    expect(repertoireMovesAt(grown, fenAfter('d4 Nf6')).map((added) => added.san)).toEqual(['c4', 'Nf3']);
    expect(repertoireMovesAt(grown, fenAfter('d4 Nf6 c4'))).toEqual([{ san: 'e6', source: 'level', addedAt: '2026-01-04' }]);
  });

  it('ignores the additions made for the other side', () => {
    expect(withAdditions(repertoire, [{ side: 'w', addedAt: '2026-01-04', moves: draftMoves([move('e4')]) }])).toEqual(repertoire);
  });
});

describe('playedLine', () => {
  const habits: PlayedGame[] = Array.from({ length: 10 }, () => ({ side: 'b', moves: ['d4', 'd5'], score: 1, playedAt: '2025-06-01' }));
  const repertoire = createRepertoire(habits, 'b', '2026-01-01');
  const played = (line: string) => playedLine(repertoire, line.split(' '), habits);

  it('adds the moves played past the repertoire, not the ones it already has', () => {
    expect(played('d4 d5 c4 e6').moves.map((added) => added.san)).toEqual(['c4', 'e6']);
    expect(played('d4 d5 c4 e6').complete).toBe(true);
    expect(played('d4 d5').moves).toEqual([]);
  });

  it("an opponent's move alone is not an addition: it waits for the player's answer", () => {
    expect(played('d4 d5 c4').complete).toBe(false);
  });

  it("an opponent's move that transposes is added once answered, even with the repertoire's own move", () => {
    const known = (moves: string): PlayedGame[] => Array.from({ length: 10 }, () => ({ side: 'w', moves: moves.split(' '), score: 1, playedAt: '2025-06-01' }));
    const white = createRepertoire([...known('d4 Nf6 c4 e6 Nc3 d5 Bg5'), ...known('d4 d5 c4 e6 Nc3 c5')], 'w', '2026-01-01');
    const line = playedLine(white, 'd4 d5 c4 e6 Nc3 Nf6 Bg5'.split(' '), []);
    expect(line.moves.map((added) => added.san)).toEqual(['Nf6']);
    expect(line.complete).toBe(true);
  });
});

describe('takeBack', () => {
  // 1.d4 ♘f6 donné, puis 2.c4 joué sur l'échiquier, puis un clic sur la partie qui ajoute 2…e6 3.♘c3 ♗b4.
  const built = [move('d4 Nf6', 'habit'), move('d4 Nf6 c4'), move('d4 Nf6 c4 e6'), move('d4 Nf6 c4 e6 Nc3'), move('d4 Nf6 c4 e6 Nc3 Bb4')];
  const lines = (moves: readonly DraftMove[]) => moves.map(({ path }) => path.join(' '));

  it('takes back every move one click on the game added, then the move played before it', () => {
    const once = takeBack(built, [1, 2], ['d4', 'Nf6']);
    expect(once && lines(once.draft)).toEqual(['d4 Nf6', 'd4 Nf6 c4']);
    expect(once?.path).toEqual(['d4', 'Nf6', 'c4']);
    const twice = once && takeBack(once.draft, once.steps, ['d4', 'Nf6']);
    expect(twice && lines(twice.draft)).toEqual(['d4 Nf6']);
    expect(twice?.path).toEqual(['d4', 'Nf6']);
  });

  it('never takes back the moves the build was given, but takes back the move kept from the game', () => {
    const given = [['e4', 'c5']];
    const fresh = draftStart(given, undefined);
    expect(takeBack(fresh.draft, fresh.steps, ['e4', 'c5'])).toBeUndefined();
    const kept = draftStart(given, ['e4', 'c5', 'd4']);
    const back = takeBack(kept.draft, kept.steps, ['e4', 'c5']);
    expect(back && lines(back.draft)).toEqual(['e4 c5']);
    expect(back && takeBack(back.draft, back.steps, ['e4', 'c5'])).toBeUndefined();
  });
});
