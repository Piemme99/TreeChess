"""Normalise Chess.com archives + Lichess ndjson into one games.json (one record per game)."""
import glob, io, json, sys, datetime
import chess.pgn

S = sys.argv[1]
ME = "piemme78"
out = []

# Chess.com: rapid + blitz since 2025-09 (the last year before the switch to Lichess)
for f in sorted(glob.glob(f"{S}/data/*.json")):
    month = f.split("/")[-1][:7]
    if month < "2025-09":
        continue
    for g in json.load(open(f))["games"]:
        if g.get("rules") != "chess" or g.get("time_class") not in ("rapid", "blitz"):
            continue
        white = g["white"]["username"].lower() == ME
        me, opp = (g["white"], g["black"]) if white else (g["black"], g["white"])
        res = me["result"]
        score = 1.0 if res == "win" else 0.5 if res in (
            "agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient") else 0.0
        oppres = opp["result"]
        term = {"timeout": "time", "resigned": "resign", "checkmated": "mate", "abandoned": "abandon"}
        termination = term.get(res if score == 0 else oppres, "draw" if score == 0.5 else "other")
        pg = chess.pgn.read_game(io.StringIO(g["pgn"]))
        sans, clocks = [], []
        node = pg
        board = pg.board()
        while node.variations:
            nxt = node.variations[0]
            sans.append(board.san(nxt.move))
            board.push(nxt.move)
            clocks.append(nxt.clock())
            node = nxt
        tc = g["time_control"].split("+")
        start = pg.headers.get("UTCDate", "") + " " + pg.headers.get("StartTime", "")
        try:
            ts = datetime.datetime.strptime(start, "%Y.%m.%d %H:%M:%S").replace(tzinfo=datetime.timezone.utc).timestamp()
        except ValueError:
            ts = g["end_time"]
        out.append(dict(source="chesscom", id=g["uuid"], ts=ts, end=g["end_time"], speed=g["time_class"],
                        initial=int(tc[0]), inc=int(tc[1]) if len(tc) > 1 else 0,
                        color="w" if white else "b", rating=me["rating"], opp=opp["rating"],
                        score=score, termination=termination, sans=sans, clocks=clocks,
                        opening=pg.headers.get("ECOUrl", "").split("/")[-1]))

# Lichess: everything (recent months)
for line in open(f"{S}/lichess/games.ndjson"):
    g = json.loads(line)
    if g.get("variant") != "standard" or "clock" not in g:
        continue
    white = g["players"]["white"].get("user", {}).get("id") == ME
    color = "white" if white else "black"
    me, opp = g["players"][color], g["players"]["black" if white else "white"]
    winner = g.get("winner")
    score = 0.5 if winner is None else 1.0 if winner == color else 0.0
    st = g["status"]
    termination = {"outoftime": "time", "resign": "resign", "mate": "mate", "timeout": "abandon"}.get(
        st, "draw" if score == 0.5 else "other")
    sans = g["moves"].split()
    clocks = [c / 100 for c in g.get("clocks", [])]
    out.append(dict(source="lichess", id=g["id"], ts=g["createdAt"] / 1000, end=g["lastMoveAt"] / 1000,
                    speed=g["speed"], initial=g["clock"]["initial"], inc=g["clock"]["increment"],
                    color="w" if white else "b", rating=me.get("rating"), opp=opp.get("rating"),
                    score=score, termination=termination, sans=sans, clocks=clocks,
                    opening=g.get("opening", {}).get("name", "")))

out.sort(key=lambda x: x["ts"])
json.dump(out, open(f"{S}/games.json", "w"))
import collections
print(len(out), collections.Counter((x["source"], x["speed"], f'{x["initial"]//60}+{x["inc"]}') for x in out))
