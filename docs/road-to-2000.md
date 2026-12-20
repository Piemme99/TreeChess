# Road to 2000 — what coaches, research and data say about getting from 1600 to 2000

Research of 2026-11-29, for PMG (1600 Chess.com, plateau for months) and for a learning layer in Kumquat. Four searches
in parallel: coaches and improvement authors, research and large-scale data, diagnosing weak points from games,
published programmes and adherence. Product decisions stay in `frontend/src/features/openings/DECISIONS.md`; this file is
a reference with its sources, not a plan.

Limits: Lichess blogs and forums answered 403 and Reddit was unreachable, so their claims come from search snippets,
marked *(snippet)*. No controlled study shows that any tool or programme raises a rating; most of what follows is
coach opinion, correlational data, or vendor data. Confidence is given where it matters.

## The ten things to remember

1. **At 1600 the limit is safety, not knowledge.** Heisman's "passive hope chess" is "the type usually found in
   players rated 1200-1700": the player believes he checks for danger but does not look at every check, capture and
   threat after each candidate move ([chess.com](https://www.chess.com/article/view/passive-vs-basic-hope-chess)).
   Every coach surveyed and every adult log agree.
2. **Games are not lost in the opening.** In 336 M blitz moves, moves 1–10 are the cleanest of the game (6.6 % blunders,
   28.8 cp lost on average) against ~60 cp for moves 11–30 ([Jordi641](https://www.chess.com/blog/Jordi641/hunting-for-context-in-336-million-blitz-moves)).
   An adult who climbed 1400→2000: "the openings never seemed to be the real issue"
   ([saychess](https://saychess.substack.com/p/from-1400-to-2000-in-blitz-on-chesscom)).
3. **Playing more is the least efficient hour.** 44,213 Chess.com accounts: players spend > 90 % of their time playing,
   while review, lessons and puzzles are 3.61× more efficient per hour (Southwick et al. 2026, *Psychological Science*,
   [summary](https://www.citedrive.com/en/discovery/not-all-practice-is-created-equal-longitudinal-evidence-from-over-40000-chess-players/)).
   Serious solo study is the best predictor of rating in the expertise literature (Charness et al. 2005). The
   counter-example: 1,592 blitz games in a year for −3 points.
4. **Reviewing a game is worth as much as playing it** (Solon), engine off first (Heisman, Bartholomew, Pruijssers,
   Neiksans), and only the big swings (Studer: > ±2; ChessMood: "big blunders and opening mistakes").
5. **Slow games with increment, no bullet.** 15+10 minimum for most (Bartholomew, Solon, Berdayes), 30+5 or slower for
   Heisman. Blitz is disputed (ChessMood: fine if analysed; Bartholomew: "too fast to offer serious improvement value").
6. **The ⅓ rule**: a third playing + reviewing, a third solving (tactics, calculation), a third one topic at a time
   (openings, endgames or strategy), tilted towards the biggest weakness (Studer, Solon). ChessMood: 45 % study /
   45 % practice / 10 % fixing.
7. **Daily tactics, 15 min minimum** (Kabadayi, Neiksans, Berdayes). Repeating the same set (Woodpecker) is not proven
   better than new puzzles; "the best tactics are the ones you'll actually do"
   ([Solon](https://www.zwischenzug.gg/p/the-woodpecker-method-revisited)).
8. **The clock decides a lot.** At 2000, 12 % of moves are blunders with > 1 min left and 22.7 % in the last 10 s
   (Jordi641). Heisman: having 15 min left when the opponent has 5 is worth about +200 points.
9. **2000 is a multi-year horizon, not a 6-month deadline.** Lichess blitz data: among 1600–2000 players, only ~10 %
   ever gain > 100 points and ~1 % > 200; those who gain 100 took 3–4 years
   ([jcw024](https://github.com/jcw024/lichess_database_ETL/blob/main/README.md), *medium*: blitz, unfiltered). A
   45-year-old at 1600 putting 10 h/week has a median gain of 35 points a year
   ([SmarterChess](https://www.chess.com/blog/SmarterChess/how-many-rating-points-do-players-gain-annually)). The fast
   end: 1400→2000 rapid in under 2 years at 2–3 h/day
   ([Chessable](https://www.chess.com/blog/Chessable/7-things-i-learned-from-reaching-2000-in-2-years)).
10. **Rating is too noisy to judge a month.** A player of constant strength swings by more than 100 points *(snippet)*.
    Goals that work are process goals (d = 1.36) far ahead of outcome goals (d = 0.09)
    ([Williamson 2022](https://tandfonline.com/doi/full/10.1080/1750984X.2022.2116723)).

## 1. What limits a 1600

| Limit | Who says so | Evidence |
|---|---|---|
| Blunders: hanging a piece, missing the opponent's threat | Heisman (hope chess 1200–1700), Solon ("safety" under 2000), Kabadayi (tactical consistency "poor around 1500") | At 2000, 9.3 % of moves in balanced positions lose > 100 cp; 14.7 % at 1200 (Jordi641, 3+0) |
| Converting won positions | Naroditsky (turn advantages into concrete gains), Aimchess "advantage capitalisation" | Blunder rate when ahead: 19.6 % at 2000, 24.5 % at 1200 (Jordi641) |
| Time management | Heisman ("take almost all your time", speed up before the last minutes) | Error rate flat until ~10 s, then sharp rise ([Anderson et al. 2016](https://ar5iv.labs.arxiv.org/html/1606.04956)); bump when the low-time alarm sounds ([chess-blunders](https://github.com/Antiochian/chess-blunders)) |
| Not recognising critical positions | Heisman, Pruijssers | Position difficulty predicts a blunder far better than skill or time (0.73 vs 0.55 vs 0.53, Anderson et al.) |
| Endgames (rook endings, Lucena, Philidor) | Kabadayi, Silman, Blanco García | Silman's course: class C (1400–1599) basics, class B (1600–1799) next |
| Psychology: playing too fast, tilt | ChessMood, forums, an improver's log (76 % of his mistakes were "mind errors") | No consistent tilt effect across players, only in some individuals ([JQAS 2025](https://www.degruyterbrill.com/document/doi/10.1515/jqas-2025-0035/pdf), *snippet*) → measure per player |
| Openings | Only ChessMood weighs them heavily (30 % of study; it sells opening courses) | The cleanest phase of the game (see 2. above) |

## 2. The weekly routine

**Allocations published by coaches**

| Source | Split | Volume |
|---|---|---|
| Studer / Solon | ⅓ play + review, ⅓ solving, ⅓ one topic | Start at ⅓ of the stated time, add 30–60 min only after a fully completed week |
| ChessMood (1500–2000) | 45 % study (½ tactics, 30 % openings, 10 % middlegame, 10 % endgame), 45 % practice, 10 % fixing | Number of games fixed before the session (~9 fast, 2–5 slow) |
| Kabadayi (1400–1800) | Openings 30 min + blitz 45 · Puzzle Rush 15 + rapid 30 + review 20–30 · calculation 45 + lessons 30 · strategy 1 h · endgames 1 h · classical 2 h + analysis 30 + log 15 · rest | ~8 h/week; at 5–6 h halve strategy and endgames |
| IM López (1600→1800) | 1 h openings, 1 h calculation, 3 h play + analysis | 5 h/week, ~2 years for 1600→1800 |
| Solon, minimum "1-1-1" | 1 puzzle a day, 1 serious game a week (reviewed), 1 concept a month | — |

Sources: [Studer](https://nextlevelchess.com/day5-smart-chess-plan), [Solon](https://www.zwischenzug.gg/p/how-to-create-a-study-plan),
[ChessMood](https://chessmood.com/chess-study-plans/for-advanced-players),
[Kabadayi](https://chess.com/article/view/cm-can-kabadayis-intermediate-advanced-study-guide-1400-1800-elo),
[four coaches](https://www.chess.com/blog/checkycheckyrumba/how-to-climb-from-1600-to-1800-four-coaches-share-their-experience),
[1-1-1](https://www.chess.com/article/view/chess-1-1-1-study-plan).

**Session rules that come back**: a number of games fixed in advance (ChessMood), stop after 2–3 losses in a row
*(snippet)*, at most 8–10 blitz games a session (Kabadayi), fewer games with more effort each and stop after a loss
([forum account 1500→1800](https://www.chess.com/forum/view/community/what-did-you-do-to-progress-beyond-1500-1600-in-rapid-classical)),
a few days off every few weeks (Chessable blogger: 1549→1807 in 5 weeks right after a break).

**Placing a 1600 Chess.com player in the classic curricula**: Steps method 3–4, Yusupov orange then blue, Silman up to the
end of class B, then class A from 1800. These bands are FIDE-like and optimistic; a Chess.com 1600 sits below the FIDE
1600 cohort (ChessDojo: FIDE 1600–1700 ≈ Chess.com rapid 1800–2000).

## 3. Analysing one's own games

Consensus procedure (Heisman, Pruijssers, Studer, Bartholomew):

1. **Right after the game, engine off**: mark the critical moments: long thinks, doubts, turning points, the end of
   your preparation. Note why you chose your move.
2. Analyse those positions yourself.
3. **Then the engine**, to catch tactical errors on both sides (a missed win, a move that gave one away).
4. For each big swing, two questions: *why is the engine's move better?* and *why did I play mine?* (Studer). The second
   answer is the useful one.
5. **Turn it into a rule**: "check the opponent's ideas before mine". Write 2–4 lessons per game.
6. **Record the clock**: a mistake made in 10 seconds is not the same problem as one made in 10 minutes (Heisman).
7. Weekly: reread the losses a few days later in a "why I'm losing" file; monthly: rebuild the plan around the recurring
   causes (Chessable blogger).

Pruijssers: 1–3 serious games a week, 20–40 min each.

## 4. Weak points: categories, detection, remedies

Coaches categorise by **the cause in the thinking**, not by the motif: didn't look, looked badly, miscalculated,
misjudged, didn't know (Heisman's 18 thought-process errors; Vasquez's "skill / knowledge / behaviour"; Studer's
"why"). An engine sees the motif and the phase, never the cause: only the player can say why he played the move.

| Weakness | Detectable from games with… | Reliability | Remedy |
|---|---|---|---|
| Hanging piece / opponent threat missed | engine + tagger on the opponent's best reply (Lichess `cook.py`: hangingPiece, fork, pin…) | High | Blunder check (*Is Your Move Safe?*), "which move is the blunder" drill, own positions in spaced review |
| Own tactic missed | engine + tagger on the best move | High | Puzzles of the motifs missed most |
| Calculation error | forcing line + eval that collapses 1–3 plies later + long think | Medium | Calculation exercises (10–15 min each) |
| Positional / plan | small repeated losses (50–150 cp) in quiet positions | Low | Model games in one's openings, one structure at a time |
| Opening | first move out of the repertoire, cp lost before move 12–15, score per line | High | Repertoire repair — **what Kumquat does today** |
| Endgame | result changes with ≤ 7 pieces (tablebase), by endgame type | High ≤ 7 pieces | Drills of the endgame that loses points, play the position out against an engine |
| Conversion | % of games reaching +2 that are won, against peers at the same rating | Medium (overrates when +2 came from an opponent blunder) | Play own won positions out against an engine (Aimchess) |
| Defence | % of games at −2 saved | Medium | Play own lost positions out |
| Time trouble | `%clk`: clock left at the decisive error, error rate under 10–30 s, losses on time | High if clocks are kept | Time budget per move number, slower controls |
| Playing too fast | think time < 10–30 s on a move losing ≥ 100 cp in a non-trivial position | Medium–high | Fixed checklist before each move |
| Tilt | score after a loss vs baseline, game started minutes after a loss | Medium, per player | Stop-loss, games per session fixed in advance |

Sources: [Heisman](https://www.chess.com/blog/danheisman/types-of-chess-thought-process-errors),
[Studer](https://nextlevelchess.com/game-analysis-mistake), [Vasquez](https://nickvasquezmd.substack.com/p/mind-the-gap),
[cook.py](https://github.com/ornicar/lichess-puzzler/blob/master/tagger/cook.py),
[Chess Engine Lab](https://chessenginelab.substack.com/p/evaluation-time-score),
[conversion caveat](https://lichess.org/@/TotalNoob69/blog/calculating-your-conversion-rate/wPW57bju) *(snippet)*.

**What the tools do** (detailed in `docs/competitors.md` for openings): they all converge on the same 5–6 axes —
tactics (own and opponent's), opening, endgame, conversion, defence, clock — rated **against peers at the same rating**
(Aimchess, Chess.com Advanced Stats). Plans are short daily blocks drawn from the player's games (Aimchess weekly
plan, Chessigma "Supercoach" daily plan: *Blunder Shield 8 min*, *Patch your prep 6 min*, *Review the loss 20 min*).
None publishes its formulas, none shows rating outcomes, none sets deadlines. The most requested Lichess feature:
"learn from your mistakes" **across all games and with spaced repetition** *(snippet)*. Chessbook user: "show me how
many times I made a particular mistake" instead of one at a time *(snippet)*.

Open source to read: [ln-dev7/chess-coach](https://github.com/ln-dev7/chess-coach) (MIT, Stockfish WASM, motif + phase,
every blunder turned into a puzzle), [Bobain/chess-self-coach](https://github.com/Bobain/chess-self-coach) (MIT,
SM-2 review). `cook.py` is AGPL: port the ideas, not the code.

## 5. Sticking to a plan

- **Over-planning is the first failure.** Studer schedules 30–50 % of the time a student claims; two students claiming
  20–30 h/week were doing "about 5 hours of study and 15–25 hours wasted"
  ([nextlevelchess](https://nextlevelchess.com/study-chess-in-a-smarter-way)). People underestimate durations unless
  shown their past ([Buehler 1994](https://bear.warrington.ufl.edu/brenner/mar7588/Papers/buehler-et-al-1994.pdf)):
  build each week from what was actually done.
- **Process goals, not rating goals** (d = 1.36 vs 0.09, Williamson 2022). On complex tasks, learning goals beat
  performance goals ([Seijts 2004](https://leeds-faculty.colorado.edu/dahe7472/Sejits%202004.pdf)). ChessDojo:
  "graduate" every +100 points whatever the tasks ticked; tasks organise, they don't prove
  ([Dojo](https://www.chess.com/blog/ChessDojo/the-real-philosophy-of-the-dojo-training-program)).
- **"When X, I'll do Y"** adds d = 0.65 over a plain goal (Gollwitzer & Sheeran 2006; later meta-analyses ≈ 0.3).
- **One missed day doesn't break a habit; repeated misses do** (habit: median 66 days, 18–254,
  [Lally](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit)). Planned skips ("2 jokers a week")
  increase persistence ([Sharif & Shu](https://anderson-review.ucla.edu/emergency-reserves/)). Duolingo admits fear of
  losing a streak can stop people from starting ([blog](https://blog.duolingo.com/how-duolingo-streak-builds-habit)).
- **Fresh starts** (Monday, the 1st of the month) raise goal pursuit
  ([Dai, Milkman & Riis 2014](https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf)):
  the weekly review is the natural hook, and a missed week restarts instead of piling up.
- **Review backlog**: no new material while reviews are overdue (Anki, Chessable) — Kumquat's review already faces it.
- Why chess plans fail (forums, logs): too much opening, volume without analysis, plan not matched to real errors or
  too easy, blitz binges then quitting, tilt.

## 6. A generic 6-month template (assembled from the sources, not published as such)

Assumption: an adult with a job, 5–6 h/week (López 5 h, Kabadayi's reduced version). No source supports +400 in
6 months, so the deadlines are **process milestones**; rating counts as +100 "graduations"; 2000 is the horizon.

Weekly (~6 h): 2–3 rapid games 15+10 or slower (~2 h) · their review, big swings only (~0.5 h) · tactics and
calculation, 15 min a day minimum (~2 h) · one topic picked from the reviews (~1.5 h; openings ≤ 30 % of study,
7–10 moves deep).

| Phase | Content | Checkpoint |
|---|---|---|
| Weeks 1–2 — ramp-up | 30–50 % of the stated time; "when/where" intentions; baseline: rapid rating, puzzle success, share of losses decided by a blunder | A fully completed week before adding 30–60 min |
| Months 1–2 — tactics + review | One puzzle set sized for a 4-week first cycle; blunder check; Silman to the end of class B; mates and pawn endings | Puzzles solved at 70–80 %; fewer losses decided by a blunder |
| Months 3–4 — calculation + concepts | Long puzzles (10–15 min); one concept a month from the "why I'm losing" file; Lucena, Philidor; repertoire by plans | +100: graduation |
| Months 5–6 — consolidation | More 30+0 / classical games; Silman class A; Yusupov blue | Stable results against peers; new graduation; plan rebuilt |

Cross-cutting: weekly review on Sunday/Monday (lost games a few days later, patterns missed); plan rebuilt monthly;
1–2 jokers a week rather than a hard streak; after a missed week, a fresh start, not catching up.

## 7. What it means for Kumquat

**The uncomfortable finding**: Kumquat today works on the lever the sources rank lowest at 1600 (the first moves),
while the decisive ones (blunders in moves 11–30, conversion, clock, review of each game) are outside it. What Kumquat
does have is the right loop: games imported automatically, a check after each game, spaced review, ranking by
points to gain. That loop can carry the other levers.

**What the data stored today allows** (`played_games`, `backend/internal/repository/db.go`):

| Stored | Not stored (needed for the levers above) |
|---|---|
| Moves, **cut at 80 plies** (`playedGameMaxPlies`) | Moves after ply 80 (endgames, conversion) |
| Result, the player's rating, the day | Clocks `%clk` (both sources provide them in the PGN), time control / speed (read at import, then dropped), opponent's rating, how the game ended (time, resignation, mate), the hour |

So a first step independent of any product choice: keep the full game, the clocks, the speed, the opponent's rating and
the termination at import. Without it, nothing beyond openings can be diagnosed.

**Ideas the research supports, from most to least sourced** (to grill, not decided):

1. **The decisive error of each lost game**, found by Stockfish (already in the browser), with its phase, motif
   (`cook.py`-style tagger), clock left and think time. The thing every coach and tool converges on.
2. **One-tap cause** after each decisive error: didn't look / miscalculated / misjudged / didn't know / time. The gap
   in every tool surveyed; it is the "why" coaches care about.
3. **Own decisive errors in spaced review**, next to the opening review — what Lichess users ask for most.
4. **Weak points ranked by points lost**, extending today's `priorities` from openings to blunders, conversion, clock,
   endgames: the same "points to gain" vocabulary, a wider field.
5. **A weekly plan with a review ritual**: ⅓ play+review / ⅓ solving / ⅓ the top weak point; built from what was done
   the previous week; jokers; a fresh start on Monday; rating shown with its noise band and +100 graduations.
6. **Serious-game hygiene**: share of games at 15+10 or slower, games per session, results after a loss — measured
   for this player, not assumed.

## Disagreements and unverified points

- Openings: ChessMood 30 % of study vs Solon/Studer "maintenance"; some say memorisation becomes essential near 2000.
- Blitz as training: ChessMood yes if analysed, Bartholomew/Solon no. No study either way.
- Woodpecker vs new puzzles: no controlled study; vendor data only (+35 points, 105 users, no control group).
- Share of time playing: ⅓ (Studer) vs ~⅔ reported by the ChessGoals survey.
- Southwick 2026 per-activity figures (puzzles ≈ games per hour, review and lessons 5–6× more) come from a social-media
  summary, **not confirmed** in the paper.
- No population data on losses on time by rating; no Heisman "what to study by rating" table found.
