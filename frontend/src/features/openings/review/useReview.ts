import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import type { CheckedGame } from '../checks/checkedGame';
import { buildOpeningTree } from '../domain/openingTree';
import { recentGames } from '../domain/period';
import { gamesUntil } from '../domain/replay';
import type { PlayedGame, Side } from '../domain/playedGame';
import type { Repertoire } from '../domain/repertoire';
import { answeredAfterGames, dueCount, mastery, missedInPractice, seededState, withGames, type ReviewCard, type ReviewState } from '../domain/review';
import { encountersOf, gameAnswersOf, lapsesOf, reviewWeight } from './weights';
import { readStored, writeStored } from '../workshop/storage';


/** `finished` : le jour de la dernière séance menée au bout, que la semaine du plan compte. */
type Stored = Record<Side, [string, ReviewCard][]> & { finished?: string };
type Answers = Record<Side, ReviewState> & { finished?: string };

const read = (): Answers | null => {
  const stored = readStored('review');
  if (!stored) return null;
  const parsed = JSON.parse(stored) as Stored;
  return { w: new Map(parsed.w), b: new Map(parsed.b), finished: parsed.finished };
};

/** La révision du répertoire : semée à sa création d'après les habitudes, puis tenue à jour réponse après réponse. */
export function useReview(games: readonly PlayedGame[], repertoires: Record<Side, Repertoire>, lived: readonly CheckedGame[], today: string, start: string) {
  const [stored, setStored] = useState<Answers>(() => read() ?? seed(games, repertoires, start));
  useEffect(() => writeStored('review', JSON.stringify({ w: [...stored.w], b: [...stored.b], finished: stored.finished } satisfies Stored)), [stored]);

  const lapses = useMemo(() => lapsesOf(lived), [lived]);
  const played = useMemo(() => gameAnswersOf(lived), [lived]);
  const state = useMemo(() => ({ w: withGames(stored.w, played.w), b: withGames(stored.b, played.b) }), [stored, played]);
  const due = useMemo(() => ({ w: dueCount(repertoires.w, state.w, today), b: dueCount(repertoires.b, state.b, today) }), [repertoires, state, today]);
  const known = useMemo(() => {
    const sides = [mastery(repertoires.w, state.w, today), mastery(repertoires.b, state.b, today)];
    const positions = sides[0].positions + sides[1].positions;
    return positions ? (sides[0].known + sides[1].known) / positions : 0;
  }, [repertoires, state, today]);
  const encounters = useMemo(() => {
    const recent = gamesUntil(recentGames(games, today), today);
    return { w: encountersOf(recent, 'w'), b: encountersOf(recent, 'b') };
  }, [games, today]);
  const weight = useCallback(
    (side: Side) => reviewWeight(lapses[side], encounters[side], repertoires[side], start),
    [lapses, encounters, repertoires, start],
  );

  return {
    state,
    finished: stored.finished,
    due,
    /** La part du répertoire sue, des deux côtés ensemble. */
    known,
    weight,
    answer: (side: Side, key: string, right: boolean) =>
      // En transition : le coup joué s'affiche d'abord, le recalcul du dû et du su vient après.
      startTransition(() =>
        setStored((current) => ({ ...current, [side]: answeredAfterGames(current[side], played[side], key, right, today) })),
      ),
    finish: () => setStored((current) => (current.finished === today ? current : { ...current, finished: today })),
    missedInPractice: (side: Side, key: string) => setStored((current) => ({ ...current, [side]: missedInPractice(current[side], key, today) })),
    forget: () => setStored(seed(games, repertoires, start)),
  };
}

function seed(games: readonly PlayedGame[], repertoires: Record<Side, Repertoire>, start: string): Record<Side, ReviewState> {
  const habits = recentGames(games, start).filter((game) => game.playedAt < start);
  return {
    w: seededState(repertoires.w, buildOpeningTree(habits, 'w', 40), start),
    b: seededState(repertoires.b, buildOpeningTree(habits, 'b', 40), start),
  };
}
