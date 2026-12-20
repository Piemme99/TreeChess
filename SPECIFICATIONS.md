# Kumquat — Technical Specifications

What the running app does, checked against the code on 2026-11-24. When this document and the code disagree,
the code wins: fix this document in the same PR.

The v1 (JSONB repertoires, PGN import, sync, training, dashboard, explore, email/password sign-in) was removed on
2026-11-17 and 2026-11-22; its spec is the version of this file before #321 in git history.

## 1. Where things are documented

| Topic | Source of truth |
| --- | --- |
| Product decisions of the v2 (screens, thresholds, what comes first, what was rejected) | [`frontend/src/features/openings/DECISIONS.md`](frontend/src/features/openings/DECISIONS.md) (the folder's layout: its `README.md`) |
| Domain vocabulary (repertoire, game check, addition, weak opening, worked line…) | [`CONTEXT.md`](CONTEXT.md) |
| Commands, conventions, traps, auth and rate-limit summary | [`CLAUDE.md`](CLAUDE.md) |
| Setup, project tree, deployment, infrastructure security | [`README.md`](README.md) |
| HTTP routes, DB schema, configuration, external calls | this document |

## 2. Overview

Kumquat builds a player's opening repertoire from their own Lichess games (and Chess.com ones if they add their
username) and trains it. The server imports and
stores the games and the player's decisions; everything else (opening tree, repertoire, game checks, weak openings,
review schedule, practice) is computed in the browser from those two inputs (`frontend/src/features/openings/domain/`).

- **Signed-in player**: games come from `GET /api/v2/games`, decisions from `GET /api/v2/state` and are written back
  with `PUT /api/v2/state/:key`.
- **Demo** (signed-out "Try it on a sample player"): PMG's fixture games replayed day by day, decisions in
  `localStorage` under `kumquat.v2.<key>`. No game or decision goes to the server; the explorer still goes through
  the relay (cached positions only, §3.4), and the app still tries `POST /api/auth/refresh` at load.

### 2.1 Pages (`frontend/src/App.tsx`)

| Production | Dev only | Page |
| --- | --- | --- |
| `/v2/home` | `/dev/home` | Home: what waits (hero card + rows), sign-in, first import |
| `/v2/tree` | `/dev/tree` | Repertoire tree; tasks via `?task=check` / `?task=weak&side=…&line=…` |
| `/v2/review` | `/dev/review` | Review session (spaced repetition) |
| `/v2/practice` | `/dev/practice` | Practice game against the explorer (`?side=w\|b&line=…`) |
| `/v2/openings` | `/dev/flame-graph` | Openings: flame graph and priorities (computer view, reached from the ⋯ menu) |

Any other path (`/`, old v1 URLs, `/login` after OAuth) redirects to Home, keeping its query string. `/dev/*` routes
are not built in production.

## 3. HTTP API (`backend/main.go`)

All JSON. Errors are `{"error": "message"}`, sometimes with a machine-readable `"code"`. Colours on the wire are
`"white"` / `"black"` (the frontend uses `'w'` / `'b'`).

| Method | Path | Auth | Rate limit (per IP) | Does |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | — | global | `{"status":"ok"}`, or `"degraded"` (503) when Postgres does not answer |
| GET | `/api/explorer/:database` | optional | global | Lichess explorer relay, `lichess` or `masters` (§3.4) |
| GET | `/api/auth/lichess/login` | — | auth | Starts Lichess OAuth (PKCE); `?next=` a local path to come back to |
| GET | `/api/auth/lichess/callback` | — | auth | Ends OAuth: sign-in, or account deletion (§3.5) |
| POST | `/api/auth/refresh` | refresh cookie | auth | Rotates the refresh cookie, returns a new access token |
| POST | `/api/auth/logout` | refresh cookie | auth | Revokes the refresh cookie |
| POST | `/api/auth/dev-login` | loopback | — | Only with `DEV_LOGIN`: a session without Lichess (§3.5) |
| GET | `/api/auth/me` | JWT | global | The signed-in user, with a derived `lichessLinked` boolean (never the token) |
| POST | `/api/auth/account/deletion` | JWT | global | Deletes the account (§3.5) |
| POST | `/api/v2/games/import` | JWT | import | Starts the game import, 202 with its state (§3.1) |
| GET | `/api/v2/games/import` | JWT | global | State of the last import, `{"status":"none"}` if never run |
| PUT | `/api/v2/games/chesscom` | JWT | import | `{"username"}`: links a Chess.com account and starts the import (§3.1) |
| DELETE | `/api/v2/games/chesscom` | JWT | global | Forgets the Chess.com account and its games, 204; 409 while an import runs |
| GET | `/api/v2/games` | JWT | global | `{"games": [...]}`, every imported game, cut at 80 plies |
| GET | `/api/v2/games/full` | JWT | global | `?keys=` or `?since=`: whole games with clocks (§3.1) |
| GET | `/api/v2/state` | JWT | global | `{"state": {key: value, ...}}`, `{}` when nothing is stored |
| PUT | `/api/v2/state/:key` | JWT | global | Replaces one key (§3.2), 204 |
| GET | `/api/v2/analyses` | JWT | global | `?keys=`: the stored engine analyses of those games (§3.3) |
| PUT | `/api/v2/analyses/:source/:id` | JWT | global | Stores or replaces one game's analysis (§3.3), 204 |

Rate limits are in-memory, keyed on the client IP from `RealIP()` (trusted proxy hops only): global 100/min
(burst 20), auth 20/min (burst 10), import 6/min (burst 3; the app starts an import once per load and per account, from any v2 page,
`source/useGameSource.ts`). In production
nginx adds 10 req/s (burst 20) on `/api/` and 5/min (burst 5) on all of `/api/auth/` (`frontend/nginx.prod.conf`).
JWT routes run under a 30 s request timeout, except `POST /api/v2/games/import`. Body limit 10 MB.

### 3.1 Game import (`internal/services/played_game_import.go`)

- Needs a Lichess-linked account (`lichess_username` and a stored token), else 403 `code: "lichess_sign_in"`.
- Runs in the background (20 min budget), detached from the request: leaving the page does not stop it. A second
  start while one is running returns the running state; a `running` import with no progress for 5 min reads as
  `failed` ("the import stopped before the end") and can be restarted.
- Reads `GET https://lichess.org/api/games/user/{username}` (NDJSON, `perfType=blitz,rapid,classical`, finished
  games, oldest first, `clocks=true`) with the player's token. The first import reads everything; the next ones read from the day
  before the most recent stored game. A game already stored gets its moves and the fields below again when they differ
  (an upsert on the primary key), never its colour, score, day or `seq`, so its rank in the games list does not move.
- Refresh: games imported before they were kept whole are cut at 80 plies, without clocks. While
  `played_game_imports.full_games_at` is null (every player at the first boot with it), each source is read from
  12 months ago, or from the day before its most recent game when that is earlier. The import that ends without a
  failure sets it; an interrupted or failed one leaves it, and the next import refreshes again: a source that
  keeps failing (a closed Chess.com account) makes every import re-read 12 months, at no cost but time. Older games
  stay as they are.
- Then, when the player linked a Chess.com account, reads its monthly archives on the public API (no account, no
  token: `GET https://api.chess.com/pub/player/{username}/games/archives`, then each `…/games/{YYYY}/{MM}`, with a
  `User-Agent` naming Kumquat): every month the first time, then from the month of the day before the most recent
  stored Chess.com game. Each source has its own "most recent game": a newer Chess.com game must not skip Lichess
  games. One source failing does not undo the other; the error names it.
- Keeps a game only if it is standard chess (Chess.com: `rules` `chess`, standard start), blitz/rapid/classical
  (Chess.com: blitz/rapid; daily is left out), finished, played by that username, and all its
  plies replay legally through `notnil/chess` (`AlgebraicNotation.Decode`: 8 s for PMG's 6 380 Chess.com games,
  2 min 40 with `Game.MoveStr`). A Chess.com score comes from the player's `result` (`win`; `agreed`, `repetition`,
  `stalemate`, `insufficient`, `50move`, `timevsinsufficient` are draws; anything else a loss), its moves from the
  PGN. Stored: colour, every ply as space-separated SAN, score (1, ½, 0
  for the player), the player's rating, the day of the last move (UTC). Both sources also keep the clock after each
  ply (`clocks`, not kept unless there is one per ply), the time control, the speed, the opponent's rating and how
  the game ended.
  - Lichess: `clocks` (one more after a resignation, a loss on time or an agreed draw: the clock of the side to move,
    dropped), `clock.initial` / `clock.increment`, `speed`; no `winner` is `draw` whatever the status, else
    `mate` → `checkmate`, `resign` → `resignation`, `outoftime` → `time`, `timeout` (the opponent left) →
    `abandonment`, anything else `other`.
  - Chess.com: the `[%clk H:MM:SS.s]` comment after each move of the PGN, `time_control` (`600` is 10+0, `900+10`
    is 15+10), `time_class`; the end is read in the loser's `result` (either player's for a draw): a draw kind →
    `draw`, `checkmated` → `checkmate`, `resigned` → `resignation`, `timeout` → `time`, `abandoned` →
    `abandonment`, anything else `other`. The PGN is read in one pass without regular expressions (variations
    dropped), so reading whole games costs no more than the first 80 plies did. Saved by batches of 100; `imported` counts
  only new games (refreshed ones do not), and the frontend reloads the games when it is above 0.
- Import state: `{status: "none"|"running"|"done"|"failed", imported, error?, startedAt, finishedAt?, firstDoneAt?,
  chesscom?}` (`chesscom`: the linked Chess.com username).
- `PUT /api/v2/games/chesscom` checks the username's shape and asks `GET …/pub/player/{username}`: unknown → 404
  "No Chess.com player is called X"; Chess.com down → 502; another account already linked → 409 (remove it first).
  Anyone's games can be read: Chess.com has no sign-in to prove the account is the player's.
  `firstDoneAt` is the end of the first successful import: the repertoire is born that day and later imports do not
  move it.
- `GET /api/v2/games` returns games ordered by `played_at`, then arrival `seq`. Each is
  `{source, id, color, moves, score, rating?, playedAt}`, `moves` cut to the first 80 plies (what the opening tree
  reads; the whole game is in `/api/v2/games/full`) with `source` `lichess` or `chesscom` and `id` the game id
  there (Chess.com: its `uuid`). Older Chess.com games arriving later shift the ranks, so the frontend keys set-aside
  checks on `source:id`; those stored by rank before Chess.com existed are read as the rank among Lichess games.
- `GET /api/v2/games/full` returns whole games, in the same order, for either `?keys=lichess:abc,chesscom:uuid`
  (at most 200, duplicates ignored, unknown or another player's keys left out) or `?since=YYYY-MM-DD` (the player's
  serious games played on or after that day: `time_initial` ≥ 600 s, any increment). Giving both or neither, a
  malformed key or day is 400. `frontend/nginx.prod.conf` raises the request line limit to 16 KB for 200 Chess.com
  keys. Each game is `{source, id, color, moves, clocks, initial, increment, speed,
  termination, score, rating, opponentRating, playedAt}`; the fields below `moves` that the import did not store
  (games imported before them) are `null`. `clocks`: centiseconds left on the mover's clock after each ply;
  `initial`, `increment`: seconds; `termination`: `checkmate`, `resignation`, `time`, `draw`, `abandonment`,
  `other`.

### 3.2 Player state (`internal/handlers/player_state.go`)

One JSON value per key, per user, in `player_state.state`. Accepted keys: `additions`, `causes` (the cause named for
a game's decisive error, `{"lichess:abc": "clock"}`), `convert` (the won positions to convert, a Leitner card per
game key, like `review`), `ignored-checks`,
`kept-moves`, `plan` (the current weekly plan: its focus, start day and baseline,
`{"focus": "won-lost", "since": "2026-12-14", "baseline": 0.41}`), `plan-history` (the plans finished and the weeks
held, `{"done": [{"focus": "won-lost", "since": "…", "until": "…", "baseline": 0.41, "end": 0.33, "passed": true}],
"held": ["2026-12-14"]}`), `removals`, `review`, `worked` (any other is 400). The body must be valid JSON and at most 1 MiB
(413 beyond). A PUT replaces that key only (`state || jsonb_build_object(key, value)`), so two pages writing two keys
do not overwrite each other. What each value means is in the openings `DECISIONS.md`.

The frontend (`workshop/storage.ts`) writes 300 ms after a change, retries up to 3 times, and flushes pending writes
with a `keepalive` fetch on `pagehide`. On a signed-in account's first load, values still kept in `localStorage`
(`kumquat.v2.lichess:<user>.<key>`) are sent to the server for every key the server does not have yet.

### 3.3 Game analyses (`internal/handlers/game_analyses.go`)

The browser engine analyses a game once (§5); the server keeps the result so that another device or a later visit
reads it. One row per game in `game_analyses`, deleted with the game (unlinking Chess.com, deleting the account).

- `PUT /api/v2/analyses/:source/:id` with `{engine, positions}`: `engine` names the engine and its setting
  (1–40 characters among letters, digits and `._/+=-`); `positions` holds one entry per position, before each move
  and after the last one, so exactly the game's plies + 1 (else 400). Each entry is `{cp, mate?, best?}`: centipawns
  from White's view (|cp| ≤ 32 000), the signed moves to mate (|mate| ≤ 500, 0 on a mated position), the engine's
  move in UCI. A game that is not the player's is 404. Writing again replaces the analysis. Body at most 1 MiB.
- `GET /api/v2/analyses?keys=lichess:abc,chesscom:uuid` (same key rules as `/api/v2/games/full`) returns
  `{"analyses": [{source, id, engine, positions, analysedAt}]}` for the keys that have one, in no particular order.
  The frontend ignores an analysis whose `engine` is not its own setting, and redoes it.

### 3.4 Explorer relay (`internal/handlers/explorer_proxy.go`)

Forwards `GET {LICHESS_EXPLORER_BASE_URL}/{lichess|masters}` with the signed-in user's Lichess token (Lichess requires
one for every database since November 2026). Only known parameters pass, from closed lists: `fen` (validated),
`variant=standard`, `moves`/`topGames`/`recentGames` (0–30), and for `lichess` only `speeds` and `ratings` (deduplicated
and sorted). Responses are cached in `opening_explorer_cache` for `LICHESS_EXPLORER_CACHE_TTL_HOURS` (7 days by
default), keyed on the parameters with the FEN's clock fields dropped, and shared by all users.

- Cache hit: served to anyone, signed in or not.
- Miss without a session: 403 `lichess_sign_in`; signed in without a Lichess token: 403 `lichess_not_linked`.
- Upstream 429: 429 `rate_limited` with `retryAfterSeconds`; token rejected: 403 `lichess_token_invalid`; Lichess
  down: 502 `upstream_unavailable` or `upstream_error`.

The browser client (`features/openings/services/explorer.ts`) sends one request at a time, 250 ms apart, pauses
60 s after a 429, keeps answers in `localStorage` with no expiry (keys `kumquat-explorer:<url>`), and turns a 403
`lichess_*` into the sign-in prompt.

In dev without a backend, `VITE_LICHESS_TOKEN` in `frontend/.env.local` lets the frontend query Lichess directly.

### 3.5 Authentication and account deletion

Lichess OAuth only (`internal/handlers/oauth.go`, `internal/services/oauth_service.go`), PKCE, no scope (the game export, the explorer and `/api/account` need none).
The OAuth state and code verifier travel in an `oauth_state` cookie (10 min, path `/api/auth/lichess`), AES-GCM
sealed with a key derived by HKDF from `JWT_SECRET`. The callback finds or creates the user by
`(oauth_provider, oauth_id)` and stores the Lichess access token, encrypted at rest with another HKDF-derived key
(tokens stored in clear before that are encrypted at boot by `EncryptLegacyLichessTokens`). The access token never
appears in the redirect: the callback sets the refresh cookie and redirects to `FRONTEND_URL` + `next`, or to
`/login` (`?new=1` for a new account; `?error=…` on failure), which the frontend routes to Home.

- **Access JWT**: HS256, 15 min by default, kept in memory only (`frontend/src/services/api.ts`); a 401 triggers one
  coalesced refresh.
- **Refresh token**: `refresh_token` cookie, httpOnly, `SameSite=Strict`, path `/api/auth`, 30 days, stored hashed.
  Single use: a rotated token is marked `consumed`; presenting a consumed one revokes all the user's refresh tokens.
- **Account deletion** (`POST /api/auth/account/deletion`, body `{"username": "<typed username>"}`, must match):
  - a Lichess account answers `{"redirect": "<Lichess URL>"}`; the account is deleted only when the callback
    authenticates the Lichess account linked to it, then redirects to `/v2/home?deleted=1` (else
    `/v2/home?deletion=failed`). A stolen access JWT alone deletes nothing.
  - an old account without Lichess (email era) is deleted on proof of a valid, unconsumed refresh cookie (204), else
    403.
  - Deleting a user cascades to every table holding their data.

**Dev sign-in** (`internal/handlers/dev_login.go`). With `DEV_LOGIN=true` (`scripts/local-stack.sh`; the backend
refuses to boot with it in production or with Secure cookies), `POST /api/auth/dev-login` opens a session without
Lichess and sets the refresh cookie, as the OAuth callback does. It answers only this machine: a connection from
loopback (the TCP peer, not `RealIP()`) whose `X-Forwarded-For`, if any, names loopback only, and whose `Host` and `Origin`
name localhost or a loopback address: a visitor from the network relayed by Vite's dev server, or a page under a
domain name that points at the machine, gets a 403. Body, all optional: `username` (default `dev`; its
`oauth_id` is `dev:<username>`, which no Lichess id can be), `reset` (the account starts over), `games` (as
`GET /api/v2/games/full` returns them: `color`, `moves`, `score`, `playedAt`, optionally `id`, `rating`, `clocks`…,
every move validated) and `importedOn` (the day the repertoire is born, today by default). Without `games` or
`importedOn` the account lands on the import screen. The account carries `DEV_LICHESS_TOKEN` as its Lichess token
(a placeholder without it: the explorer then answers 403 `lichess_token_invalid`), its syncs ask Lichess nothing,
and the per-IP rate limits of this table are lifted while `DEV_LOGIN` is on.

### 3.6 Background work

`CleanupService` runs every `CLEANUP_INTERVAL_MINUTES` (60 by default): deletes expired refresh tokens and expired
explorer cache rows. Game imports run in their own goroutines (§3.1).

## 4. Database (`backend/internal/repository/db.go`)

PostgreSQL 17. No migration files: `runMigrations()` runs a list of idempotent statements at every boot, under
advisory lock `1001` so two instances do not race. To change the schema, append a statement there. The effective
schema after boot:

```sql
CREATE TABLE users (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username              VARCHAR(50) NOT NULL UNIQUE,
    oauth_provider        VARCHAR(20),
    oauth_id              VARCHAR(255),
    created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    lichess_username      VARCHAR(50),
    lichess_access_token  TEXT,                              -- encrypted (AES-GCM)
    UNIQUE (oauth_provider, oauth_id)
);

CREATE TABLE refresh_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    consumed   BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX idx_refresh_tokens_user    ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash    ON refresh_tokens(token_hash);
CREATE INDEX idx_refresh_tokens_expires ON refresh_tokens(expires_at);

CREATE TABLE opening_explorer_cache (
    cache_key  TEXT PRIMARY KEY,
    response   JSONB NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_opening_explorer_cache_expires ON opening_explorer_cache(expires_at);

CREATE TABLE played_games (
    user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source    VARCHAR(20) NOT NULL,          -- 'lichess' | 'chesscom'
    source_id VARCHAR(40) NOT NULL,          -- Lichess game id, Chess.com uuid
    color     VARCHAR(5) NOT NULL,           -- 'white' | 'black'
    moves     TEXT NOT NULL,                 -- SAN plies, space-separated (up to 80 for games imported before clocks)
    score     REAL NOT NULL,                 -- 1, 0.5, 0 for the player
    rating    INTEGER,
    played_at DATE NOT NULL,
    seq       BIGSERIAL,                     -- arrival order, keeps ranks stable
    -- null for games imported before they existed:
    clocks          INTEGER[],               -- centiseconds left after each ply, one per ply
    time_initial    INTEGER,                 -- seconds
    time_increment  INTEGER,                 -- seconds
    speed           VARCHAR(10),             -- 'blitz' | 'rapid' | 'classical'
    termination     VARCHAR(12),             -- 'checkmate' | 'resignation' | 'time' | 'draw' | 'abandonment' | 'other'
    opponent_rating INTEGER,
    PRIMARY KEY (user_id, source, source_id)
);

CREATE TABLE played_game_imports (
    user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    status        VARCHAR(10) NOT NULL,      -- 'running' | 'done' | 'failed'
    imported      INTEGER NOT NULL DEFAULT 0,
    error         TEXT,
    started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at   TIMESTAMPTZ,
    first_done_at TIMESTAMPTZ,               -- backfilled from finished_at for existing 'done' rows
    full_games_at TIMESTAMPTZ                -- first import that ended without failure since games are kept whole
);

CREATE TABLE chesscom_accounts (           -- a username only: Chess.com's API is public
    user_id   UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    username  VARCHAR(25) NOT NULL,
    linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE player_state (
    user_id    UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    state      JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE game_analyses (               -- not `analyses`: that v1 name is dropped at boot
    user_id     UUID NOT NULL,
    source      VARCHAR(20) NOT NULL,
    source_id   VARCHAR(40) NOT NULL,
    engine      VARCHAR(40) NOT NULL,      -- engine and setting, e.g. sf18-lite/n120k
    positions   JSONB NOT NULL,            -- [{cp, mate?, best?}], the game's plies + 1
    analysed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, source, source_id),
    FOREIGN KEY (user_id, source, source_id) REFERENCES played_games ON DELETE CASCADE
);
```

`oauth_provider = 'lichess'` with an `oauth_id` is what makes an account a Lichess account (§3.5); accounts from the
email era have neither.

**Dropped at boot**: the v1 tables `games`, `viewed_games`, `engine_evals`, `game_fingerprints`,
`dismissed_mistakes`, `dismissed_gaps`, `analyses`, `repertoires`, `categories`, and the function
`check_repertoire_limit()`; then the leftovers of email/password sign-in and of the v1 sync: the table
`password_reset_tokens`, the index `idx_users_email` and the `users` columns `password_hash`, `email`,
`password_changed_at`, `chesscom_username`, `last_lichess_sync_at`, `last_chesscom_sync_at`, `time_format_prefs`.
Before each of these purges, the first production deploy exported the whole database on the server, kept out of the
backup rotation: `backups/v1-final.sql.gz` (#262) and `backups/legacy-auth-final.sql.gz`.

## 5. Engine and other calls from the browser

- **Stockfish 18 NNUE lite**, WASM, vendored in `frontend/public/stockfish-18-lite.{js,wasm}`, run in a dedicated Web
  Worker (`frontend/src/features/openings/services/engine.ts`, `services/stockfishConfig.ts`). Threads: up to 4 on desktop (cores − 1),
  1 on mobile (2 with ≥ 6 cores). Multi-threading needs `SharedArrayBuffer`, hence the COOP/COEP headers set in
  `vite.config.ts` and `nginx.prod.conf`. Evaluations are cached in memory by `depth|fen`; nothing is stored.
- **Game analysis** (`frontend/src/features/openings/analysis/`): a second worker, 1 thread, hash 32 MB,
  `ucinewgame` per game, `go nodes 120000` on every position, no cloud eval; each position waits until the first
  worker is idle. Results are stored with `PUT /api/v2/analyses/…` under the engine string `sf18-lite/n120k-t1`
  (§3.3); an analysis under another string is redone.
- **Lichess cloud eval** (`https://lichess.org/api/cloud-eval`, `multiPv=1`) is asked first for every position;
  Stockfish runs only when Lichess does not know it. After a 429 the cloud is skipped for 60 s.
- **Lichess analysis board** links (`https://lichess.org/analysis/pgn/…`) open a game or a line for deeper study.
  Never chess.com.
- Opening names come from the bundled `lichess-org/chess-openings` dataset (`shared/data/openings.json`).

## 6. Configuration (`backend/config/config.go`)

The backend loads `../.env` if present (production reads `.env.production`, see `README.md`).

| Variable | Default | Notes |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `production` switches to JSON logs, forces Secure cookies, enforces the secret length |
| `DATABASE_URL` | — (required) | `sslmode=prefer` in the production compose files |
| `JWT_SECRET` | — (required) | ≥ 32 bytes in production (boot fails otherwise); also seeds the HKDF keys |
| `JWT_EXPIRY_MINUTES` | 15 | Access token lifetime; takes precedence over `JWT_EXPIRY_HOURS` |
| `JWT_EXPIRY_HOURS` | — | Legacy override, used only when `JWT_EXPIRY_MINUTES` is unset |
| `PORT` | 8080 | API port |
| `METRICS_PORT` | 9090 | Prometheus `/metrics`, separate server, not exposed publicly |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated; a `*` panics at boot (credentials are on) |
| `FRONTEND_URL` | `http://localhost:5173` | Base of OAuth redirects |
| `LICHESS_CLIENT_ID` | — | OAuth client id |
| `OAUTH_CALLBACK_URL` | `http://localhost:{PORT}/api/auth/lichess/callback` | |
| `SECURE_COOKIES` | `false` | Ignored (always on) in production |
| `LICHESS_EXPLORER_BASE_URL` | `https://explorer.lichess.org` | |
| `LICHESS_EXPLORER_CACHE_TTL_HOURS` | 168 | |
| `CLEANUP_INTERVAL_MINUTES` | 60 | |
| `DEV_LOGIN` | — | `true` opens the dev sign-in (§3.5) and lifts the rate limits, for a backend run on the host (`make local`); boot fails in production or with Secure cookies |
| `DEV_LICHESS_TOKEN` | — | A personal Lichess token (no scope) for the dev account, so the explorer answers it |

Frontend: `VITE_API_URL` (default `/api`), `VITE_LICHESS_TOKEN` (dev only, §3.4). Vite's dev server reads
`API_PROXY` (relays `/api` to that backend, same origin as the pages) and `VITE_CACHE_DIR` (its dependency cache,
`frontend/.vite` by default).

## 7. Server behaviour worth knowing

- **Logs**: `log/slog`, text at debug level in development, JSON at info level in production, to stdout.
- **Security headers** on every API response (`securityHeaders` in `main.go`): nosniff, `X-Frame-Options: DENY`,
  `Referrer-Policy`, HSTS, a strict CSP, `Permissions-Policy`. nginx sets its own for the static app.
- **Timeouts**: read 10 s (headers 5 s), write 120 s, idle 60 s; graceful shutdown 10 s, the cleanup worker joined
  before the DB pool closes.
- **DB pool**: 2 to 20 connections; 5 s per query (`config/limits.go`) on the user and refresh-token repositories only, the
  others run under the caller's context (30 s on JWT routes, the import's 20 min budget, none for the explorer relay); 10 s for an account deletion, 30 s for the
  boot migrations.
- **Metrics**: Echo Prometheus middleware, prefix `kumquat`; Prometheus and Grafana in `monitoring/`.
