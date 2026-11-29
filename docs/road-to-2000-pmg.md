# Road to 2000 — PMG's diagnosis and roadmap

2026-11-29. Applies `docs/road-to-2000.md` to PMG's own games. Choices: rapid, 5 h/week.

## Method

- **Games**: 1,881 from the last 12 months. Chess.com (Piemme78) Sep 2025 → May 2026: 741 rapid 10+0, 459 blitz.
  Lichess (Piemme78) since May 2026: 194 rapid (170 at 10+0, 23 at 15+10), 487 blitz (mostly 3+2).
- **Engine**: Stockfish 18 at 120k nodes on every position, with clocks taken from the PGNs.
- **Error thresholds**: a *blunder* loses ≥ 15 points of winning chance (Lichess formula, Lichess threshold).
  *Decisive error* = the biggest blunder of a non-won game, played while not already lost.
- **Three groups compared at 10+0**, with the same script and engine settings:
  - PMG (910 games);
  - his opponents in the same games (910 games, same level);
  - 1,314 sides from 657 Lichess games where both players are rated 2000–2300 (mean 2124). These were taken from
    47 players of the hourly Rapid Arena, berserk excluded.
- **Code**: `scripts/game-diagnosis/` (Python, python-chess). `normalize.py`, then `analyze.py <dir> 120000`, then
  `report.py` / `compare.py`.
- **Limits**: the motif tagger is a rough heuristic, and "quiet move" means "not a capture, fork, check or mate
  threat". The 2000+ group is a convenience sample. Only 23 games at 15+10.

## Ratings

| | Now | 12 months ago | Note |
|---|---|---|---|
| Chess.com rapid (10+0) | 1617 (May 2026) | 1507 | Best ever 1622: plateau around 1600 since Jan 2026, dip to 1493 in April (172 games) |
| Lichess rapid | 1670 | — | Flat 1650–1720 since May |
| Lichess blitz | 1553 | 1326 (May 2026) | +230 in 6 months; 174 games in November |
| Lichess puzzles | 1924 | — | Chess.com puzzles peak 1957: he knows the patterns better than he plays them |

## Diagnosis: PMG vs his opponents vs 2000+ (10+0)

| Metric | PMG | Opponents | 2000–2300 |
|---|---|---|---|
| Blunders per game (before being lost) | **1.75** | 1.59 | 1.32 |
| Blunder rate per move, undecided position | **5.9 %** | 5.9 % | 3.6 % |
| Winning chance after move 10 | **56.6 %** | 43.4 % | 50 % |
| Decisive error in the opening (≤ move 12) | 16 % | 27 % | 11 % |
| Games reaching ≥ +3 | 61 % | 50 % | 52 % |
| … of which lost | **22 %** | 12 % | 13.5 % |
| Games at ≤ −3 saved | 15.5 % | 27 % | 19 % |
| After an opponent's blunder, free capture not taken | **36 %** | 36 % | 26 % |
| Clock left at move 20 / move 30 | **62 % / 36 %** | 79 % / 60 % | 78 % / 57 % |
| Seconds per move, moves 13–30 (undecided) | **12.5** | 7.3 | 6.8 |
| Blunder rate moves 15–40, clock 50–100 % | 9.3 % | 9.8 % | 5.0 % |
| … clock 25–50 % | **12.6 %** | 8.2 % | 5.2 % |
| … clock 0–25 % | **14.0 %** | 8.8 % | 7.8 % |
| Per 100 moves: piece left hanging | **0.72** | 0.53 | 0.29 |
| Per 100 moves: mate threat allowed | **0.22** | 0.12 | 0.07 |
| Losses on time / losses | 8.5 % | 6.2 % | 10.7 % |

Also measured, in all of PMG's games:
- **No tilt.** Score after a loss is 54 %; after 3 losses in a row, 49 %. Score does not fall with the game number in
  a session.
- **Openings by side.**
  - As White, every family is at ≥ 57 % winning chance after move 12.
  - As Black, the weakest are against 1.d4 / Queen's pawn (43–50 %, scores 40–46 %) and the English (47 %, score
    38 %).

### What it says

1. **The opening is a strength, not the problem.** PMG leaves the opening better than his opponents and better than
   the 2000+ group. His decisive errors fall in the opening less often than his opponents'.
2. **Converting is PMG's own weakness**, beyond the general level gap.
   - He gets to +3 more often and earlier than his opponents (move 16 vs 22).
   - He loses 22 % of those games, against 12 % for players of his level.
   - These 123 games are **29 % of his rapid losses**.
   - In them, the first blunder comes a **median 5 moves** after reaching +3, with half the clock left and 14 s spent.
     So it is not mainly time trouble: he relaxes once he is winning.
   - Converting at the 2000+ rate would turn about 48 games around, ≈ +5 % score ≈ **+35 Elo** on its own.
3. **The clock is spent in the wrong place.**
   - He spends 70 % more time per middlegame move than the others.
   - His blunder rate with a full clock is no better than his opponents' (9.3 vs 9.8 %). So the extra time buys no
     accuracy.
   - He then reaches move 30 with a third of his clock. From there his blunder rate rises (12.6–14 %), while his
     opponents' does not.
   - 10+0 has no increment, which makes this worse. Heisman: always play with increment.
4. **Safety is the general gap to 2000.** Compared with the 2000+ group:
   - pieces left hanging: × 2.5;
   - mate threats allowed: × 3;
   - free captures not taken: 36 % vs 26 %.

   His 1924 puzzle rating says the patterns are known. What is missing is the systematic check on every move:
   Heisman's "hope chess".

## Roadmap (5 h/week, rapid)

**Serious games: Lichess 15+10**, the coaches' minimum. It has an increment, so the clock problem can no longer
wreck the end of the game. Only 23 games so far, but scoring +10 points above expectation.

**Blitz** is outside the 5 h. It is played for fun with a game count fixed before the session. No stop-loss rule,
because no tilt was measured.

### The week

| Block | Time | Content |
|---|---|---|
| 3 serious games, 15+10 | ~2 h | Before each move, the three checks below |
| Review of each game | 3 × 15 min | Engine off: mark the moment you were winning and the moments you hesitated. Then engine. One-word cause for the decisive error: *didn't look / miscalculated / misjudged / didn't know / clock* |
| Tactics | 5 × 15 min | Half: Lichess puzzle themes *defensive move*, *hanging piece*, *mate in 2*, as "what does he threaten?". Half: your own decisive errors, in review |
| Conversion | 30 min | Play out against Stockfish (Lichess level 5–6), at 15+10, a +3 position from **your own** lost games (123 available) |
| Openings | 15 min | Kumquat maintenance only, with priority on Black against 1.d4 and the English |

### Three rules at the board

1. **Winning = slowing down.** For the 5 moves after reaching a won position, before every move, list *his* checks,
   captures and threats. Trade pieces, do not hunt for more.
2. **Every move, two questions**: what does his last move attack, and what is left undefended after mine?
   (hanging piece × 2.5, mate threats × 3).
3. **Clock budget.** Easy moves are played fast; the time goes to critical positions (Heisman). Benchmark: at move 30
   at 10+0 the 2000s still have 57 % of their clock; PMG has 36 %.

### Checkpoints

Every 4 weeks, re-run the diagnosis on the last serious games. Targets are process goals, not ratings.

| When | Target |
|---|---|
| Week 4 | ≥ 12 serious games reviewed. Lost from +3: ≤ 17 % (today 22 %) |
| Week 8 | Hanging pieces ≤ 0.5 per 100 moves (0.72). Mate threats ≤ 0.12 (0.22). Clock left at move 30 ≥ 50 % |
| Week 12 | Blunders per game ≤ 1.5 (1.75). Lost from +3 ≤ 14 % (2000 level). Free captures missed ≤ 30 % (36 %) |
| Week 24 | Undecided blunder rate ≤ 4.5 % (5.9 %; 3.6 % for 2000+). Plan rebuilt around whatever is then the biggest gap |

**Rating**: a graduation every +100 on Lichess rapid (1770, then 1870). 2000 Chess.com is the horizon. PMG's own
offset is Chess.com ≈ Lichess − 50 at rapid, so the 2000–2300 Lichess group compared above is about the target.
Expect a multi-year climb: the median adult gains tens of points a year. PMG's own pace (+110 Chess.com rapid in
8 months, +230 Lichess blitz in 6) is already above that.

## For Kumquat

- **The diagnosis above runs on data Kumquat does not store today**: full games beyond ply 80, clocks, speed and
  termination. See `docs/road-to-2000.md` §7.
- **Cost.** About 25 s of Stockfish per game at 120k nodes on one native core (the whole year took 75 min on
  11 cores). After each new game that is affordable; a backfill of the history needs a server job, or fewer nodes and
  a long background pass in the browser.
- **The metrics that best separate PMG from 2000+** are simple to compute and explain:
  - lost from +3;
  - clock left at move 30, and blunder rate by clock;
  - hanging piece / mate threat per 100 moves;
  - free capture missed.
