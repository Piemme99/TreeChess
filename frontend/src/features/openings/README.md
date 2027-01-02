# Openings — the v2 app

"Where do my points go, and what do I work on first?" Built brick by brick from
the v2 POC (`poc/v2-macro-loop`), each brick validated before the next. The POC
is a source of ideas and validated formulas, never of code.

Pages (`App.tsx`, paths in `workshop/routes.ts`): Home, Backlog (one open point at a time, played on the board), Repertoire (the tree), Review, Practice and Openings (the
flame graph, from the ⋯ menu), published under `/v2/…` and under `/dev/…` in development (`/dev/flame-graph` for
Openings). Vocabulary (opening tree, deficit, priority, points to gain): `CONTEXT.md`.

The layout below is the current one. What was decided at each step and why is the design journal, `DECISIONS.md`:
read the section a code comment names (« Screen 2 — Home »), not the whole file.

## Layout

- `domain/` — pure, tested, no React.
  - `playedGame.ts` — the input contract. Moves are **canonical SAN already
    validated by chess.js**: the tree never replays them (chess.js costs ~0.1 ms
    per move, i.e. seconds over a history). `playedAt` is an ISO date.
  - `openingTree.ts` — games merged move by move, per side. No FEN stored.
  - `performance.ts` — player average, smoothed deficit.
  - `priorities.ts` — weak lines, proven on two time scales, weighed on the last 12 months.
  - `repertoire.ts` — the player's repertoire, one per side: moves keyed by position.
  - `replay.ts` — the games known on a replay day, and the days to come.
  - `gameCheck.ts` — one game against the repertoire: followed, left, or not covered.
  - `addition.ts` — the moves a player played to build an addition, and the repertoire grown by them.
  - `gameAlong.ts` — the game a build comes from, shown while building (PMG, 2026-11-29: preparing lost what was
    being analysed): the board follows it until it plays another move; a move of the game, clicked, plays the game
    up to it into the line being built.
  - `judgement.ts` — a move graded like on Lichess (?!, ?, ??) from two evaluations.
  - `diagnosis.ts` — an engine evaluation, its winning chances (Lichess formula), UCI to SAN.
  - `turningPoint.ts`, `lossReason.ts`, `lostGames.ts` — where a game not won turned, why, and the boxes of "Where you lose points" on Home.
  - `addressed.ts` — when an opening mistake counts as dealt with.
  - `evalBar.ts` — the evaluation bar beside the board (Practice review, building a line): filled on the winning
    chances, the lead written without sign at the end of the side ahead, like Chess.com.
  - `preparation.ts` — the Lichess explorer stats and the source of a repertoire move.
  - `level.ts` — the explorer level from the player's rating; `practice.ts` — the practice opponent's reply and
    when a practice game stops, what it leaves to settle; `analysis.ts` — the engine's judgement of each move of the player's in a game.
  - `period.ts`, `notation.ts`.
- `OpeningsPage.tsx` — the screen: priority tickets, flame graph as tiles, board panel.
- `flame/` — layout (pure), pruning and the tiles.
- `priorities/` — the priority tickets.
- `points/` — "Where you lose points": the boxes on Home, the game opened under them, the card of an opening mistake in the tree.
- `tree/` — Repertoire: the repertoire map (`repertoireMap.ts` pure, `RepertoireMap.tsx`, pan and zoom), the position
  pane (phone and wide), and `TreePage`, which also hosts the Check and Weak opening tasks.
- `backlog/` — the Backlog tab, on trial: the open points ranked (`queue.ts`, pure) and given one by one (`useBacklog.ts`) on
  a board where the moves play themselves (`useLinePlayer.ts`) and the player chooses (`flow.ts`, pure: what "Next" keeps).
- `checks/` — building an addition on the board (`BuildSession`, `BuildPanel`, the candidate moves) and the games
  checked against the repertoire (`checkedGame.ts`, `decisions.ts`).
- `source/` — where the games come from (the Lichess import or the demo) and the gate in front of the pages.
- `replay/` — the replay day, and the stored decisions read back as repertoires, worked lines and stopped moves.
- `services/` — `engine.ts` queues Stockfish evaluations on a dedicated worker; `explorer.ts` queries the Lichess
  explorer through the backend relay `GET /api/explorer/{lichess,masters}`, which uses the signed-in user's Lichess
  token ("Sign in with Lichess" in the header) and serves cached positions to everyone. In dev
  without a backend, a personal token in `VITE_LICHESS_TOKEN` (`frontend/.env.local`) queries
  Lichess directly.
- `session/` — the positions the games left, grouped by position and move (`steps.ts`), judged by the engine
  (`verdict.ts`); `useReplayedSession` feeds Home and the tree.
- `home/` — Home (`/dev/home`, "Path by use"): the simulated import on the first visit, then one hero card and
  one-line rows.
- `review/` — the review drill (`/dev/review`): `domain/review.ts` (Leitner boxes seeded from habits, the line to
  play, the opponent's reply), `useReview.ts` (stored state, lapses from game checks, weights).
- `practice/` — Practice (`/dev/practice?side=w|b`): the game against the explorer, then its review.
- `position/` — the board panel; positions are replayed on demand (`replay.ts`).
- `board/` — the board whose pieces slide from one position to the next (`pieces.ts`
  gives each piece a stable identity along a line), the playable board, and the board with arrows
  (`ArrowBoard.tsx`, arrow ink in `arrowTone.ts`). `MarkableBoard.tsx` wraps both: what the player draws with the
  right button (rules in `marks.ts`).
- `workshop/` — the Workshop art direction: colours, tones, springs, small shared objects.
- `fixtures/` — Piemme78's real games (chess.com, blitz + rapid, first 80 plies), regenerated
  by `node scripts/generate-played-games-fixture.mjs Piemme78 2026-08-09` (the end date keeps
  the tests' counts). Stand-in until the import exists.
