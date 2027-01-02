# Openings — the design journal

What was decided for the v2 at each step and why, in order, with what was rejected. Code comments point here by
section title. Code named in a section may since have moved or gone: the current layout is in `README.md`.

## Decisions, and what was rejected

- **Colour = deficit vs the player's own average**, not engine eval. Grey below 20
  games; lines under 10 games are not drawn.
- **Only the player's moves are coloured.** Opponent moves are thin grey rows: the
  player does not choose them, and the deficit already shows on their reply.
- **No sentences in graphs, English UI**: short labels and numbers.
- **A priority always ends on one of the player's moves** and says they play the
  line badly. Suggesting another opening ("better reply") was tried and removed:
  on real games it only ever proposed changing openings, which is the player's choice.
- **Two time scales.** Proving on the last year alone loses old problems still
  played rarely; proving on the whole history alone drowns recent ones. A line is a
  priority if proven on the whole history *and still current* (played, not back at
  average over 12 months), or proven on the last 12 months. All are weighed on the
  points lost over the last 12 months. A period selector was tried and removed.
- **Impact bar, not a number**: "points to gain" only serves ranking. The figure shown is the
  score on the line against the player's average ("43% · avg 53%"): "−4 pts" read as nothing,
  and it is shrunk on small samples so it is not the points actually lost.
- **The flame graph is pruned** (prototype of 2026-10-18, "Pruned" chosen over "player rows
  only" and "heat map"): lines too thin to read at the current zoom fold into one hatched
  "…" tile per parent, rows are not drawn once they cover less than 40% of the width, and
  what is folded at the root unfolds on zoom (the tree goes 24 plies deep for that). Par and
  solid recede towards the paper, priorities are pinned on their tile (a dot when folded
  below), opponent rows are thin, labels use figurines and add games and score when they fit,
  and a card follows the pointer. Measured at the root on real games: 342 tiles became 45.
- **Art direction: Workshop** (warm cream, kumquat, Bricolage Grotesque, tactile tiles,
  springs), chosen on 2026-10-17 over six other directions in three rounds: an instrument
  profiler, an editorial notebook, Riso, Arcade, Club, and "Clubhouse" (Club and Workshop in real
  wood, felt or cream, with Staunton pieces and wood sounds). Riso and Arcade were "not chess";
  adding materials and objects did not beat Workshop, whose strength is warmth, simplicity and
  stylised tactile objects. The variants were deleted on 2026-11-24 (git history before that date,
  `design-prototype/`). Everything on screen uses `workshop/theme.ts`.
- **One colour per meaning on every board** (`ARROW` in `workshop/theme.ts`): repertoire green,
  the recommended move orange, the engine blue (orange until 2027-01-01: PMG could not tell it from the red), a move that costs points red, other played moves grey. Screens ask for a
  meaning, never a colour (PMG, 2026-10-18: the engine was green on Openings, orange on Games).
- **Clicking a priority previews it** (side, zoom, board) and stays on the page: a click must give a
  preview first.
- **The board panel shows both periods** (all time, last 12 months): the tickets rank on
  the last 12 months, a single all-time score next to them reads as a contradiction.
- **Free, open source tools only** for analysis: links go to Lichess, never chess.com (its analysis is paid).
- The line view (deleted on 2026-11-17, replaced by the Weak opening task) and its decisions are in git history.

## Next: the repertoire loop

Designed on 2026-10-18 (vocabulary in `CONTEXT.md`: repertoire, game check, proposed
addition, pending decision, worked line, adherence). One
**repertoire** per side, created from the player's habits, strengthened on priorities,
enriched after each game. Shown on a **replay** of the history: the repertoire is
created from the games before 2026-01-01, then the 2026 games come in day by day.
Built one brick at a time, each visible on its own:

1. **Repertoire from habits** — *done*: `domain/repertoire.ts`, pure, no engine; a move
   enters at a fifth of the games in the position over the 12 months before 2026-01-01
   (5 games at least); an opponent reply enters at 5 games, whatever its share (changed on
   2026-10-18: at a fifth, 426 of the 530 games of 2026 were "not covered" by move 2); moves are keyed by position, so
   transpositions share them. Computed on load (stored once decisions change it, brick 4).
   Rim on the flame graph tiles, green arrows and a "Repertoire" line on the board panel.
2. **Replay and game check, on their own page** — *done* (bricks 2 and 3 merged after PMG
   found the clock confusing on the Openings screen: daily stats mixed with global ones).
   Two pages: **Games** (`checks/`, `/dev/games`, what is to decide on top: the day's games
   that left the repertoire, then the decisions left from earlier days; the rest of the day below) lives the replay day by day — "Next day"
   jumps to the next day with games (49 in 2026), "Reset" goes back and forgets the ignored
   games — and checks each game of the day against the repertoire (`domain/gameCheck.ts`:
   followed, left the repertoire, not covered), board at the deviation (red played, green
   repertoire), "Ignore" only; the undecided games of the previous days stay below. Every
   game that left the repertoire offers "Add" and "Ignore" on its day; a first "not covered"
   left alone is not kept for the next days, only one whose opponent move comes back is
   (`asksDecision`, PMG: no game without an action). A "not covered" names only the
   opponent's move, judged by Stockfish with Lichess's thresholds (`domain/judgement.ts`:
   ?! inaccuracy, ? mistake, ?? blunder); the board shows that move alone, red when it costs. Over 2026: 226 games followed, 119 left, 185 not covered; 174
   decisions, 3 a day (median), 15 at most.
   **Openings** stays the global view, computed "as of" the replay day, no clock on it.
   The repertoire does not follow the clock: only the player's decisions will change it.
   The day and the ignored games are kept in `localStorage`.
3. *(merged into 2)*
4. **Add** — *done*: on the Games page, a game that left the repertoire offers "Add" next to
   "Ignore". The player **builds** the addition by playing on the board (`checks/BuildSession.tsx`,
   `board/PlayableBoard.tsx`, on react-chessboard like the v1: drag the piece, or click it then its square), from the position before their
   move, or after the opponent's unexpected move (which goes in with the answer). The panel
   guides (since 2027-01-02 it recommends one move: Screen 2c) (`BuildPanel.tsx`, `useCandidates.ts`): a table, one row per
   candidate move (three from the explorer, the engine's move, the player's own: PMG wanted
   few), with the share and the side's score at the named level (1400–1800 blitz & rapid), the
   engine's evaluation after the move, their own games; a move the engine marks (?!, ?, ??)
   drops to the bottom of the table, faded, with no arrow on the board: not suggested, still
   one click away if the player wants it (PMG: never recommend a middling move); the engine's
   move is tagged and drawn in the engine's colour at once. PMG asked for visuals over sentences: an eval
   bar for the position, chips for the moves played so far (the last marked by the engine),
   a dot on each arrow's landing square, swatches under the board, no legend prose (a "Hint" button was tried and dropped the same
   day: every tool that helps the choice is on the table from the start). Every row is an arrow
   on the board, thicker when played more: clicking where it lands plays it, so does its row;
   any other move is played piece then square, and judged once played. At the opponent's move,
   the same table over the frequent replies (≥ 5%, four at most). Each move of "To add" is clickable to return there and open a branch, the arrow keys
   move like on Lichess (← → one move, ↑ start, ↓ end of the last branch); "Back" was
   dropped (it differed from undo only in keeping the move, invisibly). Undo, then
   "Add to my repertoire", only once a move of the player's is in. PMG preferred building to a
   drafted tree with branches to cut, tried the same day: playing and searching teaches more
   than a ready-made answer.
   Accepted additions are a log in `localStorage` (`replay/useRepertoires.ts`,
   `domain/addition.ts`): the repertoire is the created one plus the log, on both pages, and
   "Reset" empties it. Every game is checked against the current repertoire, so an addition
   settles the game that raised it and changes the checks of the days after.
   Not done yet: "Study this line" adding to the repertoire.

   The Games page left the path on 2026-11-17 (the Check task on the tree replaced it) and was deleted on 2026-11-24.
**Since 2026-10-18 ("User path"): a router with two doors ("I just played",
"I want to work") leading to one position screen, phone first, browsable like an explorer.**
Pending decisions are grouped by position (2026: 174 decisions, 58 positions). Openings,
Games and the line view leave the path; bricks 5–7 wait for the position screen.

5. **Review**: minimal debrief (red arrow played, green arrows repertoire, replay it).
6. **Worked lines**: adherence, then score against before, on the priority tickets.
7. **Engine correction at creation, and removals**. Removal by hand — *done*: "Remove …" under a
   player's move on the Tree (`domain/removal.ts`, stored as a log like the additions, key `removals`); a game is checked
   against the repertoire of its day, so removing a move does not reopen the games played with it. Proposed removal —
   *done*: `domain/stopped.ts` finds the player's moves left the last 5 times they reached the position along their
   repertoire (games merged into a trie once, ~40 ms a side on 5,600 games); they leave the review (`reviewed` in
   `useReplayedSession`) and wait on a "No longer played" card in the Tree (Remove / Keep it), reached from a Home row.
   "Keep it" is stored (`kept-moves`) and asks again only after the move is played again then left 5 times. On
   Piemme78's games at creation (2026-01-01): 5 moves a side, e.g. 1.d4 (switched to 1.e4 in May 2025).

## POC: the tree as the landing screen (grilled with PMG, 2026-10-19)

Tries the v1 repertoire tree (`features/repertoire/shared/components/RepertoireTree/`, node-link,
tidy layout, pan/zoom) as the landing screen, next to the router (`/dev/home`) so the two can be
compared.

1. **One screen, two panes, computer first.** The tree on the left, the position pane on the
   right. Below ~700 px the panes stack, unpolished: on the phone the path stays the notification
   and `/dev/session`. One tree per side, side switch in the header.
2. **The tree draws the v2 repertoire** (`domain/repertoire.ts` plus the additions log), left to
   right, one ply per column, Workshop art direction. A position reached by two move orders is drawn
   once; the other arrival is a stub "= …" that is not unfolded. Measured on Piemme78 (created on
   2026-01-01): 194 positions as White, 166 as Black, 15 plies deep, up to 10 replies at a position.
3. **Two encodings, nothing else**: edge thickness = games through it over the last 12 months;
   a badge on a node = pending decisions there, showing the games that raised them ("37"); a pin on
   a node = priority, with its rank (the pin and the tint of the player's additions left the map on 2026-11-29, too
   much on it for PMG; the legend keeps "your move", "moves to settle", "folded"). No deficit colour, no score: that is the flame graph, which
   says what the player does. Scores live in the pane. A board on hover, like the v1.
4. **Folded beyond the 6th ply, and below 2 % of the side's games** ("+N" tab on the last visible
   node, click unfolds, double click folds), except the paths to a badge, a weak opening or a fresh addition, always open: the
   landing must say where to act without zooming. The share rule was added while building brick 1:
   by depth alone the six first plies still made 135 nodes and 56 leaves as White, fitted at 23 %
   and unreadable; with it, 49 nodes and 15 leaves, fitted at 71 %.
5. **The header holds the two doors as figures**: "20 to settle" starts the session on the first
   badge, "Priority 1" focuses the first weak opening. Clicking any node fills the pane.
6. **One pane, blocks by what the position carries**: board (repertoire green, played grey), the
   repertoire's moves, then only the blocks present: "To settle" (deviation facts, Keep / Stay on /
   Prepare an answer / Skip) and "Priority n" (verdict, "Prepare what follows", Lichess link). The
   door only picks the starting node and what "Next" steps through; after the last badge, "Done for
   today" and back to the root. 1.d4 d5 as Black is both a priority and 25 checks: it shows both.
7. **"Extend from here" on every position**, opening `BuildSession` from it (same board, same
   candidate table as Keep and Prepare). Removal: by hand under a player's move (brick 7).

Bricks: (1) the tree alone on `/dev/tree` — *done* (`tree/`: `repertoireMap.ts` builds the map
from the repertoire, the recent opening tree and the marks; `fold.ts` what is visible; `mapLayout.ts`
on d3-hierarchy; `RepertoireMap.tsx` the SVG with pan, zoom, hover board; `PositionPane.tsx` a playable board
(PMG, 2026-10-19: one plays on it like on the Lichess explorer — a move walks the tree, a move off the
repertoire is said so, ← → ↑ as in "Add"); `position/arrows.ts` three arrows at most, the most
frequent deviation first then the repertoire moves most played over 12 months, thick by share, a
landing dot only on those (PMG: fewer arrows, the relevant ones; the same rule now drives the
Openings board panel); `TreePage.tsx` the two panes and the two doors
as figures); (2) the pane's blocks and "Next" — *done*: "To settle" with the facts and Keep / Stay on /
Prepare an answer (Keep and Prepare open `checks/BuildSession` in place of the two panes, back on
accept or cancel), "Priority n" with "Next priority"; the "to settle" door starts the session, which
steps through the positions (counter, "Skip for now" postpones, "Done for today" at the end), the
same blocks settle a position outside the session too. (3) "Extend from here" — *done*: `useBuilder`
now starts from a `BuildOrigin` (side, start position, moves already given, the move judged, keep)
instead of a game check; `originOf` builds it from a check, `originAt` from any position of the
tree, the board's line included when it already left the repertoire (those moves are given, and a
player's move among them completes the addition on its own). "Extend from here" is on every
position; "Prepare what follows" on a priority builds from its end. The accepted line is revealed
and selected on return. Left: the priority verdict (engine) on the pane.

**Where am I on the map** (PMG, 2026-11-29: "it is not clear at all where I am"): the path from Start to the
selected position is drawn dark and thick, the selected pill gets a ring, its next moves stay as they were, and
everything else fades (back in full under the pointer). At Start nothing fades. The rule is `emphasisOf` in
`tree/fold.ts`.

**Opening names on the tree** (PMG, 2026-12-31), small, under the move that changes the name, and only its new part
("Sicilian Defense" under c5, then "Smith-Morra Gambit" under 2.d4; `tree/openingNames.ts`). Short of room, a name slides
to its free side, then loses "Defense" or "Variation", then is cut before it touches a move, another name or a "to settle" badge, and is left
out when under five letters would remain (`fitNames` in `tree/mapLayout.ts`); the hover board gives it whole. In a narrow
panel, only the line opened and its next moves are named. "Normal Variation", "Main Line" and the like say nothing: they
are left to the hover board. A position is named once, where it is drawn, except under a move tried off the repertoire:
there the name tells which opening the player has just transposed into.

**A narrow tree is tightened, not shrunk** (2026-12-31): in a panel under 420 px the map was drawn at 55 % (moves 8 px high)
with columns sized for a wide one. Its columns now take only the room of their moves, at 80 % (12 px), and the board keeps
its size. The position opened and its next moves are framed, the path before them as far as it fits (the line above the
moves has it whole). At Start, the first two moves are shown in
their full width; short of room, Start is the one cut. At every width the other branches fade to 60 % instead of 35 %.

**The position opened never leaves the map** (2027-01-02, `tree/framing.ts`): when the line from Start does not fit, Start
gives way to the next moves, and they to the position itself; a position that was out of view comes back at mid-height. When
the map redraws (a branch unfolded, new games), the branch unfolded, else the position opened, stays where it was on screen.

**The board in the middle, a panel on each side** (PMG, 2026-12-31: "I should never have to scroll to see what is under
the board", "explore openings like on Lichess"). On the computer, from 1024 px, the board takes the height of the screen
and stays in the middle; the tree is a panel on the left, the candidate moves and what the position carries a panel on the
right. Each folds on its own to a strip at its edge, its button always in the same corner; the state is kept on the device
(`tree/panels.ts`, `tree/split.ts`). The page does not scroll, a panel that is too long scrolls alone. The tree's edge is
dragged to widen it (the board gives way) and it stays mounted when folded, so the branches opened by hand survive. The
right panel does not fold in a task or while building: the decision and "Add" are in it. Tried the same day and dropped:
three sizes (full, mini, hidden) under the moves, at the left edge, or in a dock under the board, which took the board's
height.
Walking the tree shows what building did: the moves of the Lichess explorer (up to six), the engine, the player's own
games and the evaluation bar, on every position, in or off the repertoire (`tree/useExploration.ts`); nothing of it while
the player looks for a move in Check. The recommended move is a third arrow colour on the tree, orange (the engine's, blue, until 2027-01-02); at
three arrows it replaces the least played repertoire move, never the costly one. In a task the decision comes above the
moves, otherwise the moves come first, then "Practise from here", then the decision. → follows the line one stepped back from, then the most played move. The phone
keeps its screen: board, line, repertoire moves, then the candidate moves.

**What is played is added in one click** (PMG, 2027-01-02: "Prepare this line" before adding was one click too many). The
builder is gone from browsing: off the repertoire, the card above the moves has "Add 3 moves" (`playedLine`), with Undo
in the toast. It adds the line up to the board's position, never an opponent's move alone ("Play your answer"). "Extend
from here" and the phone's "+ Add a move" went with it; "Prepare a reply", "Play on" and "Prepare after…" go to
the position, where one plays and adds. An addition works a weak opening only when it leaves the repertoire there
and answers its worst reply (`weakWorkedBy`).
**Same in the tasks** (PMG, 2027-01-02): Check, Weak opening and Gaps have no builder either (Backlog goes further: Screen 2c). A position to settle is
settled when the line added holds the move that left the repertoire (`settledBy`). Away from its position, a strip
offers "← Back to position", as for a weak opening. Lost with the builder: the game's moves listed
beside the board while building. Only Practice and Review still open `BuildSession`, in place.

## Path by use (PMG, 2026-11-16)

Why: on the phone Tree, Openings and Games looked alike (same board on top, same header, same "Next day";
Openings' top half repeats Tree and its Priorities button). The tabs split the app by data (positions,
statistics, games), not by what the player comes to do. The app is now organised around the player's uses;
the repertoire (the tree) is the object every use opens at one of its positions, not a use of its own.

1. **Import** my games and get my repertoire, **and see my weak openings** to work on.
2. **After a game**: check I followed my preparation; on a new line, analyse it and decide whether to add it.
3. **Review** my repertoire.
4. *Later*: **practise** — play openings in a loop against Lichess's most played moves, and feed the
   repertoire with what I play (the v1 "explorer training", `features/training/`, is a base). A practice
   game that leaves the repertoire is checked like a real one (use 2).

Closing use 1: **does the work pay** on a line I worked on — said where it means something, on a new game
through that line.

Challenged once by a fresh reviewer before the POC: Today was four doors (the router again), the report
competed with Today on the first day, the review quizzed moves played 2 000 times, the games card counted
games while the session counts positions. Fixed below.

**Navigation: two places, and the tools Home leads to** (PMG 2027-01-01, rule changed: there was a third tab, Roadmap then
Points lost; target path, `docs/flow/target.html`, PMG 2026-11-17). Two tabs on every screen: **Home** is the overall
picture, it says what to work on and each line opens the right tool at the right place; **Repertoire** is the tree, to
browse and extend. (A third, **Backlog**, is on trial since 2027-01-02: Screen 2c.) Only openings have tools so far; a new tool (tactics, mates, the clock) plugs into its box of "Where
you lose points" and gets no tab. Three tasks start from
Home and take the whole screen: **Check**, **Weak opening**, **Review**. A task shows a dark bar (✕ back to Home,
its name, "2 of 5") and always ends on a summary with "Back to Home". Repertoire starts no task: a position with
something to settle shows its card in place. The demo replay lives in the header's ⋯ menu. Games is dev-only;
Openings stays the computer view of the results, from ⋯. One figure, "to settle", counts decisions (a move to settle, one per screen in Check) after the
engine's verdict, the same on Home, in Check and on the tree; one name, "Weak openings", for priorities.

Home was called Today until 2026-11-17: on the first day it shows a report of the whole history, and after
days away a week of games, so "Today" misled.

### Screen 1 — Import (first visit only)

"Build your repertoire from your games", a Lichess username (the signed-in account by default), "Import",
a progress line. Leads to Home in its first-day state. The real import is the "Import" brick of "Later";
the POC replays PMG's fixture as if it came in.

### Screen 2 — Home

**The top card is the heaviest weak point; what waits is a banner and rows** (PMG, 2026-12-20, rule changed: the
hero used to be the most urgent task, and Home said nothing of where the points go). Layout checked on phone (390 px)
and PC: the same blocks in the same order; the phone keeps the figure and the button, the PC adds the cause, the
board and the full list.

- **New games** (something to settle or a decisive error to look at, `newGamesWait`): on the phone a one-line banner
  above everything, "10 new games · 7 won, 3 lost" → **"Check · 1 to settle"**, because the phone is opened right
  after a game. On the PC, the full card at the top of the right column: "11 new games", "7 won, 4 lost · prep
  followed in 9 of 11", **"Check 6 to settle · 2 decisive errors"**, then one line per game (2026-11-29,
  `dayGames.ts`): left, how the opening went — ✓ "Prep followed" to the end of the repertoire or until the opponent
  left it, ✗ "You left your prep: 3.♘c3, not 3.d4" (the engine's mark if it finds the move worse), – no prep (as
  Black, an opponent's first move off the repertoire too); right, the result as a pill (Won · Draw · Lost) and the
  colour played. A "To settle" tag marks the games behind a decision, "Back in your review" a lapse met once. A game
  through a worked line says it. A serious game with a decisive error to look at is tagged "Decisive error · move
  34". The button counts what the Check will show, never the day's games (2026-12-09, `checkLabel` in `hero.ts`).
  While the engine still reads the day's serious games, the facts say so: the button counts only the errors found.
- **Top card, "Where you lose points"** (`points/PointsLostCard.tsx`, PMG 2027-01-01, rule changed: it was the
  weekly plan): the boxes of Screen 2b; a dot opens its game under them. Nothing when no serious game lost
  is analysed.
- **"Your openings"** (PMG 2027-01-01) gathers the rest, under it or in the right column: first the weak opening that costs the most ("Weak opening", "Work on it"); none: "Review" → **"Start"** if
  due, else "Nothing to do now" → "Browse your repertoire".
- **Its rows** (on PC, under that card when there are new games, two per row from 1280 px; otherwise the right column): "To settle", "No longer played", "Review · 15 positions", "Worked openings", "Gaps",
  "Practice".

The analysis window (`analysisWindow`) is the last 200 serious games of the last 12 months (older games were not
re-read in full: no clocks, cut at move 40) plus every one since the repertoire's birth, which the Check can show.

A weak opening already **worked** is not something to do (`splitWorked`): the 12-month score would take months to
show the work, so it never takes the hero card, not even on the first day. It sits in its own row, "Worked openings"
(adherence, "Open"), and comes back to do only once the games played since the work prove it weak again (same bar
as a priority: 10 games, below average beyond noise). Meanwhile it leaves its place among the five to do to the next
weak opening, and the tree task lists the five to do first, then the worked ones. Each list is ranked by points to gain
(2026-12-31, rule changed: it was worst score first, so the line first on Home opened as "Weak opening 4").

### Screen 2b — Where you lose points (`points/`, `domain/lostGames.ts`, PMG 2027-01-01)

**Why**: Convert your wins, the weekly plan and the Roadmap went too fast. Convert often stopped at the wrong moment
(3 of 8 on PMG's games: he was still clearly better after the move), and nothing showed the whole of the points lost.
First a clear picture of where they go; helping to work on it comes after. All three were removed; what players had
saved (`convert`, `plan`, `plan-history`) stays on the server, unread.

- **One box per reason, one dot per game** (PMG's idea, a "diagramme varicelle"), over the last 200 serious games not
  won. The fullest box first. "Other" names no weak
  point to work on, so it is not a box: one quiet line under them, with small dots (PMG 2027-01-01). Terracotta: the player had held a won position; apricot: not.
  Counts, not rates: no minimum of games, no comparison.
- **Where a game turned** (`domain/turningPoint.ts`): the player's last move from a position that still held, 45 % of
  winning chances (60 % for a draw: a draw never better costs nothing and has no dot). Not the costliest move, which
  often left a game still held.
- **Its reason** (`domain/lossReason.ts`), one, in this order: **short on time** (under a tenth of the clock), **mate
  allowed**, **piece given away** (the engine's reply takes it), **missed their threat** (two points of material or more
  down within three moves of the opponent, a piece not taken back included, or a blunder the game is lost on within them;
  called "Caught by a tactic" until PMG asked what it meant: no fork nor pin is recognised), **opening mistake** (in the
  first 12 moves, PMG asked for it, and under 15 points of winning chances), **other** (PMG 2027-01-01, first called "No
  clear reason"). The opening came first until PMG saw blunders in it, such as a piece not taken back at move 11 (rule
  changed 2027-01-01): a blunder is not a hole in the preparation. On his games, 25 opening mistakes became 7. A position
  that still held at the end was lost by no move: short on time if the clock ended it, else other.
- **A dot opens its game under the boxes** (PMG 2027-01-01: see where the click leads before going): the date, the time
  control, the board where it turned, the move played and the engine's, the chances through the game, Open in Lichess.
  `?game=` in Home's address, so that Back from the Repertoire finds it open. An **opening mistake** has a button, "Work
  on it in Repertoire" (`points/links.ts`): the tree on the position where it was played, covered by the repertoire or
  not, with a card beside it; there the player prepares a move as anywhere. The other boxes have no tool yet.
- **The game can be browsed there** (PMG 2027-01-01: to see what came before and what was missed): buttons under the board,
  ← →, or the curve itself. It starts where the game turned; one move later a blue arrow shows the opponent's best answer
  (`points/browse.ts`), which the text names too. No arrow elsewhere.
- **A dot dealt with becomes a ticked ring** (PMG 2027-01-01, `domain/addressed.ts`, stored under `addressed`). By hand,
  "Mark as done", from the game or the card in the tree; by itself when the repertoire receives another move of the
  player's in that game, at the opening mistake or before it. It all ends in the tree (PMG: coming back to find the dot
  is a chore): the card turns green, "✓ done", and leads to "Next opening mistake" or "Back to Home"; when the
  repertoire already had a move there, it names it and "Got it, I play …" is enough. It stays in its box and its count: the game was lost all the same.
- Rejected: bars by phase (opening, middlegame, endgame). They say when, not what to work on, and moved from 20/11 to
  15/16 with the definition of an endgame.
- **The decisive error of Check is the same move** (PMG 2027-01-01, rule changed: it was the slip, else the biggest
  blunder), when it costs at least a blunder (15 points): under that there is no better move worth looking for.

### Screen 2c — Backlog, on trial (`backlog/`, PMG 2027-01-02)

**Why**: an automatic mode. PMG does not want to look for what to do: the app gives it. A third tab, on trial; Home, Check
and the tasks are unchanged.

- **One point at a time, no list**: the tab opens on the heaviest. Left, it goes and the next one opens by itself; Undo in the
  toast comes back to it (`currentOf`), with the line prepared there. A heavier point arriving while one is open waits its turn.
- **The moves play themselves, the player only chooses** (PMG 2027-01-02, rule changed: each point used to show its card of
  the tree, with "Prepare my move", the builder, then "Add"). The point's line plays on the board up to its position, slowly
  enough to read: 0.6 s a move, six seconds at most (PMG 2027-01-02: under two seconds was too fast; `useLinePlayer.ts`); the player picks a move with the evaluation bar, the engine and the candidate moves, all
  there at once; the opponent answers by itself with the move most played at the player's level, else the one met most in their
  games, else the engine's (`likelyReply`). One goes on as long as one likes. Stepping back stops it until the player's next
  move; there, another move can be chosen for either side. Reduced motion: the line is set down at once.
- **The best move of the table is never marked** (2027-01-02, rule changed: moves were graded against the evaluation of the position,
  computed apart, which could be higher than every move's: all marked, none recommended). The player's moves are graded against the
  best one of the table (`judgeAmong`), the engine's always being in it.
- **One recommended move, its row in orange** (PMG 2027-01-02: when every move looks good, he does not know which to choose, and
  wants no figure more to compare). On the player's moves, everywhere the candidate table shows (`checks/recommended.ts`):
  their repertoire move unless the engine marks it; else, among the moves within 3 points of chances of the best, the one
  they played most (3 games at least, half the points or more); else the one strong players play most; else the engine's. Never the game's move that
  raised the point. It waits for every evaluation, so that it does not jump; an evaluation that never comes, no orange.
  The suggestion arrow on the board is the same move, in orange, instead of the engine's blue one or its green one (PMG 2027-01-02).
  A small (i) on the row says why on hover, or a tap (PMG 2027-01-02): "In your repertoire", "You play it · 63%"…
- **One button, "Next →"** (or Enter), is the only thing to confirm: it keeps the line on the board up to the player's last move
  ("+3 moves" beside it says what) and goes on. The reply that played itself after that move is not prepared. Nothing prepared, it
  reads "Skip →". One line per point: a second variation is for the Repertoire.
- **The move on the board is the answer** (`choiceOn`): the repertoire's move again keeps it (a lapse, a mistake, a move no longer
  played); the game's move adds it; another one is added beside it. The games already imported that answered otherwise there are set
  aside: the position asks nothing until a later game. A mistake is settled by any other move, there or earlier in its game, never by
  playing the mistake again. Two answers a board cannot give stay as buttons: "Not worth it" and "Remove". Another move where one is
  no longer played is added, and the old one waits with the skipped: removing it is the player's call.
- **No "Your move here?" here**: Check asks to find the move first; the Backlog shows the evaluation at once, which would give it away.
- Its own page (`BacklogPage.tsx`), without the tree: the board takes its place.
- **What is left, by opening** (PMG 2027-01-02): a strip in the bar, "All 66" then one chip per opening and colour, variations
  together (`openings.ts`), the one that costs the most in all first. "All" is the automatic mode, the heaviest point first;
  a chip gives only the points of its opening, in the same order, and the heaviest opening left follows once it is done. In "All" the
  point's opening is outlined. The choice lasts the visit. Only whole names show (PMG: no cropped name), the point's
  opening first; "+12 ▾" unfolds them all over the board.
- **What is in it**: opening mistakes not done, positions the games left, weak openings to do, gaps, moves no longer
  played. The review is not (it changes nothing in the repertoire): it is what comes next once all is done.
- **One unit, points over 12 months** (`queue.ts`): a weak opening, its points to gain; a mistake, the chances held before
  it minus the result; a move off the repertoire, its games × what the engine says it costs; an opponent's move without
  answer and a gap, the games that go through it × 5 points of chances (Lichess's inaccuracy, also the least any point off
  the repertoire costs). That 5 is a choice, not a measure.
- **One point per position**: an opponent's move met in games that is also a gap is asked once, with the games' facts. An answer ("Keep",
  "Not worth it", "Got it", or a move kept on the board) closes the position, whatever else raised it, until a later game does.
- **Here, things pile up** (Check keeps "nothing piles up"): a move off the repertoire played twice stays until settled,
  set aside, or, for a lapse, until the player plays their repertoire move there in a later game. A move the engine does
  not blame, from an earlier day, is asked rather than joining by itself.
- **Skip** puts the point behind all the others, for good (stored under `backlog-skipped`), unless a later game raises it
  again; the end screen offers the skipped ones.

### Screen 3 — Check (use 2)

The tree with `?task=check`: the positions to settle one at a time (Add · Keep · Prepare a reply · Not worth
it, Skip for now, Undo), then "3 settled · 2 skipped for later". Games that followed the preparation make no step.
**Five decisions at a time** (2026-11-29, see "What to remember"): the ones that weigh most (`settleFirst`), the
others wait for a free place; the cap holds the "to settle" figure everywhere (Home, Check, the tree). Only a move
played again asks (2026-11-29): a lapse met once goes to Review, and what a day leaves undecided is let go.
Where the player left their repertoire (2026-11-26, idea 17 of `docs/competitors.md`), the step first asks "Your move
here?": no arrow, no move list, the map folded after the position, the keys and the bottom bar's forward off. The
player plays a move on the board ("✓ 3.♘xe5: you found your move", or "3.d4 again: not your repertoire move"), or
"Show me"; then the usual card. The "no longer played" card and, on the phone, the greyed continuation of the line wait too.
Once per position, and only in the task: browsing the tree shows the card at once.
Finding it changes nothing in Review: the game already counted the lapse.

**Then the decisive error** (2026-12-06, brick 2 of #340, `checks/errorSteps.ts`). After the opening steps, one
screen per new game (the last day played, as on Home) that is serious, not won, already analysed (`analysis/`) and
whose decisive error has no cause yet, the latest game first; the bar says "1 of 2 · decisive error". The position
before the error, the player to move, no arrow: "Move 34 · you had 1:21, you took 0:25 · Find a better move". The
player plays a move on the board, or "Show me"; then the move played (terracotta arrow) and the engine's (blue),
the winning chances before and after, what the opponent had after the move played (the engine's reply), the cause in
one tap (Didn't look · Miscalculated · Misjudged · Didn't know · Clock, stored under `causes`, with Undo), and "Open
in Lichess" (the whole game at that move: the Lichess game itself, a Chess.com game's moves on the analysis board).
"Skip for now" leaves it without a cause: like any undecided check, it is let go once a newer day of games comes. A
game still being analysed makes no step; the summary says it ("1 game is still being analysed").

### Screen 4 — Weak opening (use 1)

The tree with `?task=weak&side=…&line=…`: the card (the score in large, the average and the games in small, "Prepare
after…", "Next →", and "Done" on the last one, back to where the task was opened; trimmed on 2026-11-29, PMG found it too wordy).
When one opponent reply loses clearly more than the line (`leakOf`), the task opens after it, the player to move, with
that reply as a terracotta arrow; the weak opening is named after that position, on Home too (`shownLine`).
Accepting the preparation ends on "2 moves added · Next weak opening / Back to Home" and marks the line
**worked** from that day: new games through it report adherence (prep followed N of M).
Any addition made during the task that extends the weak line counts the same (deep in the line
too, `worksOn`). Away from the weak line, a strip under the bar offers "← Back to weak
opening N" and "Next weak opening →": the card only shows on the line itself.

### Screen 4b — Gaps (2026-11-26, idea 6 of `docs/competitors.md`)

Home row "Gaps · 212 · biggest 1 game in 5" (it says "looking…" while the explorer is read). It opens the tree with
`?task=gap&side=…&line=…` on the biggest gap (`findGaps`, `domain/gaps.ts`): the position after the opponent's move,
the player to move, a card "1 game in 5 at your level (1600–2200) reaches this position, and your repertoire has no
move here", "Play your answer" and "Next gap". A gap is read on the Lichess explorer at the
player's level, not in their games: the opponent shares multiply along the line, the player's own moves count as always
played, two move orders reaching one position add up. Goal: 1 game in 200 (Chessbook's). The explorer is read one
position at a time, one a second at most (the relay allows 100 requests a minute per IP), each answer kept in the
browser: 100 to 200 positions for both sides, about 4 s each the first time (Lichess answers in ~2 s), instant after. Preparing a move ends on "1 move
added · Next gap"; the gaps after the new move appear once the explorer has answered. No "not worth it" yet: a gap
the player does not want stays in the list, "Next gap" passes it.

### Screen 5 — Review (use 3)

- **What is due.** Spaced repetition by position where the player is to move, three boxes (1, 7, 30 days),
  a miss sends back to 1. At the import, a position the player answers with the repertoire move in ≥ 90 %
  of ≥ 10 games starts in the 30-day box (spread over the month): no quiz on 1.e4. Due from the start: the
  positions where the player varies, too few games, the additions. A position missed in a game check after
  its last review is due again, and weighs more. Games review too (2026-11-26, idea 16 of `docs/competitors.md`):
  a due position where the player plays a repertoire move in a game goes up a box as with a right answer in
  review, one not due is left alone, and a position played right and missed on the same day counts as missed.
  On PMG's games, without a single review, it takes 225 positions due on 1 May down to 172.
- **A line.** The app picks the due position that weighs most (missed in a game, then a recent addition, then
  the rest; within each, the one met in the most games over 12 months), plays the line to it by itself up to the
  player's two moves before it (further when the line begins like one already played in the session: up to
  where it leaves it, or to the first due position on the way, so the player replays no move of the session
  and skips nothing due; also past a position where the repertoire has several moves and that is not due, the
  app playing the one that leads to the target, which the player could not guess), then the player plays; opponent moves are played by the app, choosing the
  reply that leads to the most due positions; the line goes on while something is due ahead. Any of
  several repertoire moves is right.
- **Wrong**, or "Show me" → the repertoire move(s) in green on the board, the player plays it to go on, the position goes
  back to box 1. A position passed on the way that was not due is not rescheduled unless missed.
- **Changing the prep** (PMG, 2026-11-24): under "Not your move here", "I play 1.♘f3 now: add it to my repertoire →"
  opens the builder in place, the move played kept (a second choice next to the old one, as in Check). On accept the
  line goes on along the added move and the position counts as answered right; the miss is recorded only when the
  player plays the repertoire move instead (also in the builder, where it was shown), so a change of mind is never a
  lapse; a wrong move left by closing the page counts for nothing. A move set aside as no longer played is kept rather
  than added again.
- **15 due positions a session** (all of them when fewer are due), started at once from Home; the session ends with
  the line where the 15th is answered, never in the middle of a line, then "16 of 18 positions right · 2 positions to
  see again tomorrow" (every position answered counts there, the ones passed on the way too). Counted in positions,
  not lines (#261, 2026-11-22): a line reviews ~1.5 due positions whatever its length, the due positions being
  scattered over the tree, so longer lines only replay moves already known. On PMG's games 5 lines a day saw 67% of
  what was due at the start after a month, 15 positions all of it (~27 moves a day until the backlog is cleared, then
  fewer).
- **Repertoire known** (PMG, 2026-11-18): each position counts its box out of three (box 1 a third, box 3 all of
  it), one box less while its review is overdue; never reviewed or last missed (in review or in a game) counts 0,
  so missing a new position never raises the figure; every position weighs the same, so a rare sideline moves the
  figure as much as 1.e4. The positions seeded in the 30-day box count as known: the games prove them. Shown on
  Home's Review hero and row, and at the end of a session to one decimal ("47.6% → 48.1%": a session moves a few
  positions out of hundreds). On PMG's games at the import: 46% as White, 52% as Black (weighted by games it would
  read 84% and 83%, which hides the sidelines).

### Not in the POC

The real import, practice, the score comparison of worked lines.

### POC (`home/`, `review/`, `tree/`)

Dev routes, PMG's fixture as the imported history, the replay clock as time: `/dev/home` (import on the first
visit, then Home), `/dev/review`, `/dev/tree` (Repertoire, or a task with `?task=`). Published under `/v2/`.

## Import (PMG, 2026-11-17: Lichess first; Chess.com added on 2026-11-27)

Why: every visitor sees PMG's games, replayed day by day. The import replaces them with the player's own
games, stored on the server; with the decisions stored there too (brick 3), v1 can be deleted.

Facts: the fixture is PMG's **chess.com** history (blitz and rapid, 5 654 games, May 2023 to Aug 2026, first 80
plies). On Lichess PMG has 855 games (287 bullet, 375 blitz, 183 rapid). The account is Lichess (OAuth, needed by
the explorer relay). PMG chose Lichess only for now; chess.com (where his history is) can come later as a second
source of the same table.

### Screen 1 — Sign in (signed-out visitor)

"Build your repertoire from your games", **"Sign in with Lichess"** (the games and the decisions are kept on
your account). Below: "Try it on a sample player" opens today's demo (PMG's games, the replay in ⋯, everything in
the browser), unchanged.

### Screen 2 — Your games (first visit after sign-in)

The Lichess account is filled in ("Lichess · Piemme78"). One button, **"Import"**. Kept: standard chess, blitz, rapid and classical (bullet left out, as
in the fixture: too fast to follow a preparation), the first 80 plies.

### Screen 3 — Import running

"Importing your games… 1 240", the count growing. The server does the work: leaving the page does not stop it,
coming back shows where it is. PMG's 558 Lichess games took 28 s (`GET /api/games/user`, NDJSON, with the
account's token). At the end, Home in its first-day state
("Weak openings"), built from the games of the last 12 months as today.

### Later visits

Opening Home fetches the games played since the last import (a few seconds); they are the "new games" of the
hero card. No replay for a signed-in player: "Next day" and "Reset" stay in the demo only.

### Bricks

1. **Import and store** (done): `played_games` and `played_game_imports` tables, `POST|GET /api/v2/games/import`,
   `GET /api/v2/games` (`backend/internal/services/played_game_import.go`); screens 1–3; pages read their games
   through `source/` (imported games, or the demo fixture with its replay). The repertoire is born the day of the
   import from every game up to it. Decisions, additions, review and worked lines stay in the browser, one set per
   source (`workshop/storage.ts`).
2. **New games at each visit** (done): once per load of the app, the server reads Lichess from the day before
   the last known game (`since`), known games updated, never doubled; Home says "Looking for new games on Lichess…". The new games
   are those of the last day played since the import (`lastDayPlayed`), like a replay day in the demo; the import
   day stays the day of the first import (`first_done_at`), and games keep their rank (`seq`) so decisions on them
   hold.
3. **Decisions on the server** (done): `player_state`, one JSON value per key (`additions`, `ignored-checks`,
   `review`, `worked`), `GET /api/v2/state` and `PUT /api/v2/state/:key`. For an imported account the hooks read and
   write through `workshop/storage.ts`, saved 300 ms after a change and on `pagehide`; what the browser kept before
   goes up once. The demo stays in the browser. Next, per `CLAUDE.md`: `/` points to v2, then v1 is removed.
4. **Explorer ranges from the player's rating**: done as brick 1 of Practice.

5. **Chess.com as a second source** (2026-11-27, idea 31 of `docs/competitors.md`): an optional "Chess.com
   username" on screen 2, or ⋯ → "Add your Chess.com games" for an account already imported (then Home follows the
   import: "Importing your games… N so far"). The public API needs no sign-in, so the server only checks the player
   exists; ⋯ → "Remove" forgets the account and its games. Blitz and rapid are kept (Chess.com has no classical;
   daily is played with books open). Games added this way before the import day join the repertoire's birth; later
   ones are new games to check. Set-aside checks are keyed on `source:id`, since older Chess.com games shift ranks.
   The explorer level reads the Lichess ratings when there are some: Chess.com ones are much lower (PMG in blitz:
   1163 there, 1515 on Lichess). PMG's history: 5 654 games kept of 6 380 (bullet and daily left out), read in about
   15 s.

**Deleting the account** (2026-11-22, #241): ⋯ → "Delete account", type the username, "Delete with Lichess". The
server deletes only when Lichess, on the way back, authenticates the Lichess account linked to it: a stolen access
token alone deletes nothing. Back on Home: "Your account and its data are deleted", or the menu reopens with
"nothing was deleted". An old email account (no Lichess) deletes with its refresh cookie instead.

## Practice (use 4, path validated by PMG, 2026-11-18)

Why: the repertoire grows only from real games, one reply at a time. Practice meets in a few minutes the replies
players of the player's level actually play, so they decide an answer before meeting it for real, and replays their
own moves against them.

Facts (simulation on PMG's 558 Lichess games, 100 practice games per side, the player following their repertoire,
the opponent drawn by frequency among the Lichess replies of ≥ 5 % at 1600–2200 blitz & rapid): as White, 87 games
of 100 meet a reply the repertoire does not hold, median ply 8 (move 4), e.g. 1.e4 e5 2.Nf3 Nc6 3.Bb5 Bc5 4.Nxe5
Bxf2+ (6 of 100); the 13 others reach a position where the repertoire has no move of the player's (Caro-Kann Advance
4…Bf5 5.h4 h5). As Black, 75 not covered, 25 at the end of the preparation (1.e4 c5 2.d4 cxd4 3.c3 dxc3 4.Nxc3, the
Morra, 7 of 100), median ply 7. Practice finds a gap almost every game, within five moves.

### Screen 1 — Entry

A row "Practice" on Home (never the hero card: it is a choice, not something waiting), and "Practise from here" on
any position of the Repertoire tab. It is a task: the dark bar (✕, "Practice", "Game 2"). From Home the player picks
White or Black; from a position the side is the tree's and the game starts there.

### Screen 2 — The game

The board only. The player plays; the app answers at once with a reply drawn by frequency among those played at the
player's level (≥ 5 % of the games there). No hint, no mark when the player leaves the repertoire: like a real game.
The game goes on past the repertoire and stops when the position has fewer than 100 games at that level, or at move
15; "End" stops it at any time.

### Screen 3 — Review

The game move by move, each move with a badge (PMG, 2026-11-19: "see at a glance repertoire, correct, good, best,
mistake, blunder"): a book for a move of the repertoire (either side); for the player's moves out of it, the
engine's grade (`domain/analysis.ts`): ★ best (the engine's own move), ✓ good (under 2 points of winning chances
given away), grey ✓ correct (under 5), then ?! ? ?? as on Lichess; "new" for an opponent reply with no answer yet. A
repertoire move gets a second badge only for a fault. No legend (PMG, same day: most badges need none; the move
under the board names its own). The card counts the faults ("Your 9 moves: 1 mistake"), each one a chip that opens
it, with the final evaluation; under the board, the move shown with its badges, the evaluation after it and the
engine's move ("8.f3 ? Mistake −1.2 · 8.Qd2 was best"). On the board, a blue arrow (`engineArrow`): after a move
of the player's other than the engine's, the move the engine would have played (faded when the move was still good
or correct); with the player to move, the engine's move now. On the phone (PMG, 2026-11-19: "hard to see the moves
and the board at the same time") the moves are a strip under the board, the shown one centred, and the tree's bottom
bar (start, back, forward, end) steps through them; a fault chip in the card brings the board into view. PMG
(2026-11-19): without it, the review did not say whether he had played well once out of his preparation. Then the
first place it left the repertoire is a step to settle, as in Check: **Add** (the moves played after it are given,
to trim or extend in the candidate table), **Keep**, **Prepare a reply**, **Not worth it**. Then "1 settled ·
Practise again / Back to Home".

### Effects

Additions join the repertoire like any other. A repertoire move missed in practice is a lapse for Review (box 1).
Practice games are not games: they stay out of the opening tree, weak openings, worked lines and Home's new games.

### Bricks

1. **The level from the player's rating** (done, `domain/level.ts`, the whole app: the candidate tables too). The
   rating is the median of the player's last 20 imported games (blitz, rapid and classical mixed, as imported:
   the speed is not stored), 1800 without rated games (the demo: unchanged). Opponents from rating −100 to +300,
   the player's own moves from +400 and never below 2000, both rounded out to the explorer's buckets. PMG (blitz
   1515): replies of 1400–2000 players, own moves among 2000+, instead of 1600–2200 and 2200+.
2. **Play and review** (done, `practice/`): screens 1–3 from Home, review read-only. The review opens on the
   first move off the repertoire; a sound move of the player's names the repertoire move it replaced. Nothing is
   stored: a practice game is gone once the page is left. Then every move of the player's judged by the engine
   (`domain/analysis.ts`).
3. **Settle from the review** (done): the card under the review's title settles the first move off the
   repertoire as in the tree (Add / Keep / "Add it and prepare what follows", or Prepare a reply / Not worth it,
   with Undo), the builder opening in place. A game that outlived the preparation settles its first move past it
   (PMG's Philidor: the prep stops at 4.Nxd4, 4…Nf6 asks for a reply; a move of the player's there is "past your
   prep": Add or Not worth it, never a lapse). A repertoire move missed counts as a wrong answer in Review
   (box 1, due the same day, like a lapse in a game), recorded when the review opens, whatever is decided. The game's check is frozen
   when the review opens: an addition does not move the departure. Not done: the moves played after the departure
   are not given to the builder (given moves cannot be undone there).
4. **"Practise from here"** on the tree (done): a link under the position's moves, phone and wide, hidden in the
   Check and weak-opening tasks, and where the player would have no move before move 15. The line travels in the address (`?side=w&line=e4 e5 Nf3`), replayed through
   chess.js, cut at its first illegal move and at move 15. The moves already on the board are the tree's, not the
   player's: the engine does not judge them and a departure among them is no lapse (it is still offered to
   settle). "Practise again" starts from the same position.

## What to remember (PMG, 2026-11-29)

Why: after a day of blitz, Home listed every game and Check asked for every move that left the repertoire, the
lapses of earlier days piling up until settled. Players stopped coming back to it. Home should show only what is
worth remembering; a player who wants every game sees them elsewhere. Measured on the demo's 49 days of 2026
(before the engine's filter, every check settled the same day): 5 positions a day to settle (median), 11 on one day
in ten, 20 on the busiest (38 games); keeping only what repeats leaves 2, 7 and 13.

1. **Five decisions at a time** (done): Check asks the five that weigh most: repeated in the most games, then the
   worse for the engine (?? before ? before ?!, an opponent's move unjudged after them), then on the line the player met most over 12 months (a lapse on
   move 4 of the main line before one on move 14 of a sideline). The others wait until one is settled.
2. **Nothing piles up** (done). A move off the repertoire met once waits for nothing, the player's as well as the
   opponent's: it comes back when it repeats. A lapse needs no Check: the position is already due in Review, first.
   Check asks only when the player plays the same move again (a change of mind: Add or Keep). A lapse on the day
   the position was reviewed brings it back the next day: the order of the two is unknown. What a day left
   unsettled is let go, and comes back only if it repeats.
3. **Home tells what to remember, a Games page keeps everything.** The hero says "41 games · 3 to remember" with
   those three lines, not a line per game; "All games →" opens Games: every game by day with its check (✓ ! ? ·), and
   from any departure the builder used in Check. No figure and no badge there: it is a library, not a queue.

## Beyond the opening (grilled with PMG, 2026-11-29)

Why: PMG's own games (`docs/road-to-2000-pmg.md`) say the opening is his strength; his points leak after it —
won positions lost (22 % vs 12 % for his opponents), pieces left hanging, the clock. Kumquat worked only the lever
that matters least to him. Research synthesis: `docs/road-to-2000.md`.

1. **Promise**: progress from your own games, checked after each one. The opening is one field of work among
   others; Kumquat does not become a generic puzzle or coaching site.
2. **After a game, the game is the object.** The Check covers the whole game: its opening against the repertoire
   (as today), then its **decisive error** and the player's one-word **cause**. The repertoire stays the object
   of the opening work. Rejected: an analysis page next to the Check (two after-game flows, two notifications).
3. **One list of weak points**, every kind (a weak opening, losing won positions, hanging pieces, the clock…)
   ranked by **points to gain per 100 games**. Rejected: two lists (openings / the rest), which cannot be compared
   and keep the opening as the showcase. To verify on PMG's games while writing the PRD: the order of magnitude of
   a habit's points to gain against a weak opening's.
4. *(Replaced on 2027-01-01: two tabs, Home and Repertoire, see Navigation and Screen 2b.)* **Three tabs: Home · Roadmap · Repertoire** (PMG, 2026-12-20, rule changed twice: the grill chose a third tab,
   Progress; then two tabs with the weak points on Home, because opening Home PMG did not know what to work on; then,
   once Home carried the weekly plan, "a Roadmap tab where we see ourselves move forward"). Home's top card is this
   week's plan on weak point #1; the Roadmap shows the steps done, the one in progress, the next ones and the curve.
   Rejected: a Games tab (a library helps less than "where am I", and each game opens from its check).
5. *(Removed on 2027-01-01.)* **The weekly plan lives on Home** (2026-12-20, was Progress), as one row ("Week: 2/3 serious games reviewed"), the top
   card stays the heaviest weak point. **The plan counts only what Kumquat sees itself**: serious games imported, their checks,
   decisive errors replayed. Work done elsewhere (Lichess puzzle themes, converting against Stockfish) is a
   suggested link with no tick box. Rejected: ticking everything by hand (a declarative plan; checkpoints would
   measure what the player says).
6. **Serious games are rapid: 10+0 and 15+10** (rapid or slower, with or without increment). The opening check
   still runs on every game; the decisive error, the weak points and the plan read serious games only. Blitz is
   played for fun and is not diagnosed. Clock figures compare a player with peers at the same time control.
7. **The engine stays in the browser.** The history analysed is the **last 200 serious games**, in the background,
   resumed where it stopped; each new serious game is analysed after its import. 200 games separate 22 % from
   12 % of won positions lost, and describe the player's current play. Rejected: native Stockfish on the server
   for the whole history (infra and shared prod CPU for old games that weigh little). To measure: the real WASM
   time per game.
8. **Bricks, each shippable alone**: (1) the import keeps the whole game, its clocks, time control and
   termination (today cut at 80 plies, `clocks=false`), history re-imported; (2) the Check shows the decisive
   error and asks its cause, on new serious games; (3) the weak points on Home (was a Progress tab), from the last 200
   serious games; (4) the weekly plan and checkpoints. Rejected: the diagnosis before the Check (PMG already has
   it in `docs/road-to-2000-pmg.md`; the habit of reviewing each game is what he lacks).

## Game analysis (brick 2 of #340, 2026-12-06)

Once the games are loaded and the new ones imported, the browser reads the serious games (initial time ≥ 10 min)
played since the repertoire's birth (`GET /api/v2/games/full?since=`) and their stored analyses, then analyses the
missing ones, the latest first, and stores each (`analysis/gameAnalyses.ts`). A game is analysed once: another device
or a later visit reads it. A device whose engine does not start analyses nothing. `decisiveError` (`domain/fullGame.ts`)
then names the decisive error of a game not won: its turning point, if it is a blunder (Screen 2b).

**Setting, measured on PMG's games** (25 serious games, 1 910 positions, against the study's native Stockfish at
120 000 nodes): **120 000 nodes, 1 thread**, its own engine worker (`analysis/analyser.ts`), hash cleared per game.
It finds the study's decisive error in 14 of 16 games not won — the study's own engine at 250 000 nodes does no
better (14/16): the two misses are each two blunders of nearly the same size, both flagged (measured with the earlier rule, biggest blunder while not lost: an engine check, not of today's rule). On one thread the same
game gives the same analysis every time; on 4 threads two runs differed on ~92 % of positions and moved a decisive
error. Time in Chromium on the NAS (8 low-power cores): 120 ms a position, **11 s for a 90-ply game**; a phone is
expected 1.5–3× slower (not measured). Each position waits until the player's own board has nothing left to evaluate.
Lichess's cloud evaluations are not used here: one fixed setting keeps the verdicts comparable.

## UX pass (2026-12-31)

A walk through every flow at 320, 390, 768 and 1280 px, signed in, as a visitor and in the demo. Rules it set:

- **A task goes back where it started**: ✕ and the end of a task return to Home, or to the tree's position ("Practise
  from here") when it started there (`cameFrom`, `useWayBack`).
- **Review has "Show me"**, as Check does: the repertoire move is shown, the player plays it to go on, and the
  position counts as missed. Before, the only way to see the answer was to play a wrong move.
- **The demo says it is one**: a strip on Home with "Use my games", "Next day" and "Leave" (it was only in ⋯).
- **No tab without games**: signed out or before the import, the tabs led back to Home; they are hidden (once the sign-in is known: the loading
  screen keeps them, for the players who have an account).
- **A server that does not answer is not a missing import**: "Your games did not load · Try again", never the import form.
- **A page opens at its top**, a tapped move on the phone brings the board back, and the browser tab names the page.
- **Zeros are not news**: "0 weeks held · 0 steps done" is not written.

## Open in Lichess (2026-12-31)

Every position the player analyses has "Open in Lichess ↗" (new tab): the tree and its tasks, building an addition, the
review of a Practice game, Points lost, the decisive error, the flame graph (`lichessAt`). It opens the game the position
comes from, at that move, when the screen knows it and the position is still in it (a Chess.com game opened from Check
stops at move 40: the games list carries 80 plies); otherwise Lichess's analysis board
with the line, the moves after the current one included. The board is seen from the player's side. **Never while the
player is looking for a move** (Review, the recall in Check, a Practice game under way): Lichess's engine
would give the answer; in Review it comes once the answer is shown or the line is over.

## Drawing on the board (PMG, 2027-01-02)

As on Lichess, on every board the player can point at, played on or only read: right-click circles a square, right-drag
draws an arrow, the same gesture again erases it; a left click or a change of position erases everything. Nothing is
stored. **One colour, violet**: Lichess's green, red and blue already mean repertoire, costly and engine here. Mouse only;
on the phone a finger plays the move.

## Short texts (2027-01-01)

PMG: the texts are too long everywhere; a picto, a word or an arrow instead of a sentence or a paragraph. Every screen
was cut to six written words per block, and a lint rule keeps it so (CLAUDE.md, "Words on screen"). Copy quoted in
older sections may be longer than what the app now says. What changed beyond wording:

- **One way to show a mistake** (`Swing`): ✗ the move, chances before → after, the engine's move. Same on Home, in the
  Repertoire and in Check.
- **The reasons of "Where you lose points" have a picto**; their definition is a tooltip.
- **The table's column help is folded on the PC too**; "in repertoire" is the book badge.
- **Not said any more**: that a move you answered differently comes back to settle only if the engine finds it worse,
  that a move no longer played is out of the review until you decide, and how an import builds the repertoire. The
  rules themselves did not change.

## Later

- **Engine signal on the whole tree**: priorities sorted into "a move to change" and "a position to work on".
