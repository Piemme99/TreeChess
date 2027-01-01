#!/usr/bin/env bash
# The whole app on this machine, without Docker: Postgres (the host's binaries), the backend with the dev sign-in,
# and Vite. For agents and for machines that cannot reach the Docker daemon.
#
#   scripts/local-stack.sh up            start what is not running, print the addresses
#   scripts/local-stack.sh down          stop everything (the database is kept)
#   scripts/local-stack.sh save          keep the imported games: every new stack, in any worktree, starts with them
#                                        (delete .git/kumquat-local.dump to start empty again)
#   scripts/local-stack.sh reset         stop and forget the database (what `save` kept stays)
#   scripts/local-stack.sh status
#   scripts/local-stack.sh integration   the Go integration tests against this Postgres (extra args go to go test)
#
# PORT_OFFSET=n shifts every port, so several worktrees can each run their own stack.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
# Canonical: a running backend is recognised by the path of its binary, which the kernel gives without symlinks.
STATE="$(realpath -m "${LOCAL_STACK_DIR:-$ROOT/.local-stack}")"
OFFSET="${PORT_OFFSET:-0}"
# Not the ports of `make dev`: both can run side by side.
PG_PORT=$((5433 + OFFSET))
API_PORT=$((8081 + OFFSET))
METRICS_PORT=$((9092 + OFFSET))
FRONT_PORT=$((5174 + OFFSET))
PG_URL="postgres://kumquat@127.0.0.1:$PG_PORT"
API_URL="http://127.0.0.1:$API_PORT"
FRONT_URL="http://localhost:$FRONT_PORT"

# What `save` kept, shared by every worktree of this clone and out of reach of a commit.
SAVED="$(git -C "$ROOT" rev-parse --path-format=absolute --git-common-dir)/kumquat-local.dump"

need() {
    command -v "$1" >/dev/null || { echo "local-stack: $1 is not installed" >&2; exit 1; }
}

# A value from the .env of this checkout or, in a worktree, of the main one (.env is not versioned).
env_value() {
    local main_root file
    main_root="$(dirname "$(git -C "$ROOT" rev-parse --path-format=absolute --git-common-dir)")"
    for file in "$ROOT/.env" "$main_root/.env"; do
        if [ -f "$file" ] && grep -qE "^$1=" "$file"; then
            # Without the quotes a .env value may wear.
            grep -E "^$1=" "$file" | tail -1 | cut -d= -f2- | sed -E "s/^([\"'])(.*)\1\$/\2/"
            return
        fi
    done
}

# A pid file outlives a reboot, and its number may then be another program's: a process is ours only if it still
# runs what we started (the built server, or node on Vite).
alive() {
    local pid
    [ -f "$STATE/$1.pid" ] || return 1
    pid="$(cat "$STATE/$1.pid")"
    kill -0 "$pid" 2>/dev/null || return 1
    case "$1" in
        backend) [ "$(readlink "/proc/$pid/exe" 2>/dev/null)" = "$STATE/server" ] ;;
        frontend) tr '\0' ' ' <"/proc/$pid/cmdline" 2>/dev/null | grep -q 'vite/bin/vite.js' ;;
    esac
}

stop() {
    local pid
    if alive "$1"; then
        pid="$(cat "$STATE/$1.pid")"
        kill "$pid"
        # The port is free only once the process is gone.
        for _ in $(seq 1 50); do
            kill -0 "$pid" 2>/dev/null || break
            sleep 0.1
        done
    fi
    rm -f "$STATE/$1.pid"
}

wait_for() {
    for _ in $(seq 1 60); do
        if curl -sf -o /dev/null "$1"; then
            return 0
        fi
        sleep 0.5
    done
    echo "local-stack: $1 does not answer, see $2" >&2
    exit 1
}

pg_running() {
    [ -d "$STATE/pg" ] && pg_ctl -D "$STATE/pg" status >/dev/null 2>&1
}

pg_up() {
    need initdb; need pg_ctl; need psql
    # The marker says this script made the directory: `reset` deletes nothing else.
    if [ ! -d "$STATE" ]; then
        mkdir -p "$STATE"
        touch "$STATE/.local-stack"
    fi
    if [ ! -d "$STATE/pg" ]; then
        initdb -D "$STATE/pg" -U kumquat --auth=trust -E UTF8 >/dev/null
    fi
    if ! pg_running; then
        # TCP on loopback only: a socket path under a deep worktree would be too long for Postgres.
        pg_ctl -D "$STATE/pg" -l "$STATE/postgres.log" -w start \
            -o "-p $PG_PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" >/dev/null
    fi
}

database() {
    psql "$PG_URL/postgres" -tAc "SELECT 1 FROM pg_database WHERE datname = '$1'" | grep -q 1 ||
        psql "$PG_URL/postgres" -qc "CREATE DATABASE $1"
}

save() {
    need pg_dump
    pg_running || { echo "local-stack: start the stack first (make local)" >&2; exit 1; }
    # The port this stack really runs on: without its PORT_OFFSET, another worktree's games would be saved.
    local games url
    url="postgres://kumquat@127.0.0.1:$(sed -n 4p "$STATE/pg/postmaster.pid")/kumquat"
    games="$(psql "$url" -tAc "SELECT count(*) FROM played_games g JOIN users u ON u.id = g.user_id WHERE u.oauth_id NOT LIKE 'dev:%'")"
    # The dev accounts are made again from the seed: a stack with nothing else must not replace what was kept.
    [ "$games" -gt 0 ] || { echo "local-stack: no imported game here, nothing saved" >&2; exit 1; }
    # Sessions stay behind: a refresh token used in two stacks would sign both out. The file holds a sealed Lichess token.
    (umask 077 && pg_dump "$url" -Fc --exclude-table-data=refresh_tokens -f "$SAVED.new")
    mv "$SAVED.new" "$SAVED"
    echo "Saved $games games: a new stack starts with them, sign in with Lichess to find them."
}

# Gives a stack that has no database yet the games `save` kept.
restore_saved() {
    [ -f "$SAVED" ] || return 0
    [ -z "$(psql "$PG_URL/postgres" -tAc "SELECT 1 FROM pg_database WHERE datname = 'kumquat'")" ] || return 0
    need pg_restore
    # Under another name until it is whole. The Lichess token is sealed with the secret of the stack it comes from.
    if psql "$PG_URL/postgres" -q -v ON_ERROR_STOP=1 -c "SET client_min_messages = warning" \
            -c "DROP DATABASE IF EXISTS kumquat_restoring" -c "CREATE DATABASE kumquat_restoring" &&
        pg_restore --exit-on-error -d "$PG_URL/kumquat_restoring" "$SAVED" &&
        psql "$PG_URL/kumquat_restoring" -q -v ON_ERROR_STOP=1 \
            -c "DELETE FROM users WHERE oauth_id LIKE 'dev:%'" -c "UPDATE users SET lichess_access_token = NULL" &&
        psql "$PG_URL/postgres" -q -v ON_ERROR_STOP=1 -c "ALTER DATABASE kumquat_restoring RENAME TO kumquat"; then
        echo "Started from the saved games: sign in with Lichess to find them."
    else
        psql "$PG_URL/postgres" -qc "DROP DATABASE IF EXISTS kumquat_restoring"
        echo "local-stack: $SAVED could not be read, starting empty. Save again from a stack that has the games, then reset this one." >&2
    fi
}

up() {
    need go; need node; need curl
    pg_up
    restore_saved
    database kumquat

    # Always rebuilt: a backend left running on yesterday's code would answer today's check.
    (cd "$ROOT/backend" && go build -o "$STATE/server.new" .)
    if ! cmp -s "$STATE/server.new" "$STATE/server"; then
        stop backend
        mv "$STATE/server.new" "$STATE/server"
    fi
    rm -f "$STATE/server.new"
    # The backend listens on every interface: its secret is this stack's own, not one written in the repository.
    [ -s "$STATE/jwt-secret" ] || (umask 077 && head -c 48 /dev/urandom | base64 | tr -d '\n' >"$STATE/jwt-secret")
    if ! alive backend; then
        (
            cd "$STATE"
            export ENVIRONMENT=development SECURE_COOKIES=false DEV_LOGIN=true
            export DATABASE_URL="$PG_URL/kumquat?sslmode=disable"
            export PORT="$API_PORT" METRICS_PORT="$METRICS_PORT"
            JWT_SECRET="$(cat "$STATE/jwt-secret")"
            export JWT_SECRET
            export FRONTEND_URL="$FRONT_URL" CORS_ALLOWED_ORIGINS="$FRONT_URL"
            export OAUTH_CALLBACK_URL="$FRONT_URL/api/auth/lichess/callback"
            LICHESS_CLIENT_ID="$(env_value LICHESS_CLIENT_ID)"
            DEV_LICHESS_TOKEN="$(env_value DEV_LICHESS_TOKEN)"
            export LICHESS_CLIENT_ID DEV_LICHESS_TOKEN
            nohup ./server >"$STATE/backend.log" 2>&1 &
            echo $! >"$STATE/backend.pid"
        )
    fi
    wait_for "$API_URL/api/health" "$STATE/backend.log"

    if ! alive frontend; then
        [ -d "$ROOT/frontend/node_modules" ] || (cd "$ROOT/frontend" && npm ci --no-audit --no-fund)
        (
            cd "$ROOT/frontend"
            API_PROXY="$API_URL" nohup node node_modules/vite/bin/vite.js --port "$FRONT_PORT" --strictPort \
                >"$STATE/frontend.log" 2>&1 &
            echo $! >"$STATE/frontend.pid"
        )
    fi
    wait_for "$FRONT_URL/" "$STATE/frontend.log"

    cat <<MSG
App       $FRONT_URL/dev/home   (/dev/tree, /dev/review, /dev/practice?side=w, /dev/convert, /dev/roadmap, /dev/flame-graph)
API       $API_URL/api          (also under $FRONT_URL/api)
Postgres  $PG_URL/kumquat
Logs      $STATE/{backend,frontend,postgres}.log

See a page: (cd frontend && node scripts/shot.mjs /dev/home --as dev --seed fixture --base $FRONT_URL)
MSG
    [ -n "$(env_value DEV_LICHESS_TOKEN)" ] ||
        echo "No DEV_LICHESS_TOKEN in .env: the Lichess explorer will not answer the dev account (Practice, Gaps)."
}

down() {
    stop frontend
    stop backend
    if pg_running; then
        pg_ctl -D "$STATE/pg" -m fast -w stop >/dev/null
    fi
}

status() {
    local name
    for name in backend frontend; do
        if alive "$name"; then echo "$name: running"; else echo "$name: stopped"; fi
    done
    if pg_running; then echo "postgres: running on $PG_PORT"; else echo "postgres: stopped"; fi
}

integration() {
    need go
    local started=""
    if ! pg_running; then
        started=1
    fi
    pg_up
    # A base of its own, emptied first: the tests truncate every table.
    local code=0
    # Quiet about a base that did not exist yet, not about a real failure; Postgres is stopped either way.
    PGOPTIONS='-c client_min_messages=warning' psql "$PG_URL/postgres" -q -v ON_ERROR_STOP=1 \
        -c "DROP DATABASE IF EXISTS kumquat_test WITH (FORCE)" -c "CREATE DATABASE kumquat_test" &&
        (cd "$ROOT/backend" && TEST_DATABASE_URL="$PG_URL/kumquat_test?sslmode=disable" \
            go test -tags=integration -timeout 300s ./tests/integration/... "$@") || code=$?
    if [ -n "$started" ]; then
        pg_ctl -D "$STATE/pg" -m fast -w stop >/dev/null
    fi
    return "$code"
}

case "${1:-}" in
    up) up ;;
    down) down ;;
    reset)
        down
        # Only a directory this script made: LOCAL_STACK_DIR may name anything.
        if [ -f "$STATE/.local-stack" ]; then
            rm -rf "$STATE"
        elif [ -d "$STATE" ]; then
            echo "local-stack: $STATE was not made by this script, it is left as it is" >&2
            exit 1
        fi
        ;;
    save) save ;;
    status) status ;;
    integration) shift; integration "$@" ;;
    *) sed -n '2,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
