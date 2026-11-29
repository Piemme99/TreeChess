"""Diagnosis of PMG's games from games.json + evals.jsonl. Prints a text report."""
import json, math, sys, statistics as st, collections, datetime
import chess

S = sys.argv[1]
games = {f'{g["source"]}:{g["id"]}': g for g in json.load(open(f"{S}/games.json"))}
evals = {}
for l in open(f"{S}/evals.jsonl"):
    r = json.loads(l)
    evals[r["key"]] = r["plies"]

VAL = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}


def wp(cp):
    cp = max(-1000, min(1000, cp))
    return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * cp)) - 1)


def bucket(g):
    if g["speed"] == "rapid":
        return "rapid " + ("15+10" if g["inc"] >= 5 else "10+0")
    return "blitz"


def nonpawn(board):
    return sum(VAL[p.piece_type] for p in board.piece_map().values() if p.piece_type not in (chess.PAWN, chess.KING))


def motif(board_after, reply_uci, mate, me_white):
    """board_after: position after my move (opponent to move). reply: engine best reply."""
    if mate is not None and ((mate < 0) == me_white) and abs(mate) <= 5:
        return "mate threat"
    if not reply_uci:
        return "other"
    mv = chess.Move.from_uci(reply_uci)
    if mv not in board_after.legal_moves:
        return "other"
    target = board_after.piece_at(mv.to_square)
    b2 = board_after.copy()
    b2.push(mv)
    mycol = chess.WHITE if me_white else chess.BLACK
    # fork: the moved piece attacks >= 2 of my pieces worth >= 3 (or king)
    attacked = [sq for sq in b2.attacks(mv.to_square)
                if b2.piece_at(sq) and b2.piece_at(sq).color == mycol
                and (VAL[b2.piece_at(sq).piece_type] >= 3 or b2.piece_at(sq).piece_type == chess.KING)]
    if len(attacked) >= 2 and not target:
        return "fork / double attack"
    if target and target.color == mycol:
        defended = board_after.is_attacked_by(mycol, mv.to_square)
        if not defended:
            return "hanging piece" if VAL[target.piece_type] >= 3 else "hanging pawn"
        mover = board_after.piece_at(mv.from_square)
        if VAL[mover.piece_type] < VAL[target.piece_type]:
            return "piece taken by a smaller one"
        return "capture (exchange tactic)"
    if len(attacked) >= 2:
        return "fork / double attack"
    if b2.is_check():
        return "check (king attack)"
    return "quiet move / positional"


rows = []  # per game summary
moves = []  # per my move
for key, g in games.items():
    pl = evals.get(key)
    if not pl or len(pl) < 3:
        continue
    me_white = g["color"] == "w"
    sgn = 1 if me_white else -1
    board = chess.Board()
    clocks = g["clocks"]
    init = g["initial"]
    n = min(len(g["sans"]), len(pl) - 1)
    game_moves = []
    maxwp, minwp = 0, 100
    reached_win = reached_lost = False
    for i in range(n):
        mine = (i % 2 == 0) == me_white
        before = wp(sgn * pl[i]["cp"])
        after = wp(sgn * pl[i + 1]["cp"])
        if mine:
            mv = board.parse_san(g["sans"][i])
            clk_before = clocks[i - 2] if i >= 2 and clocks[i - 2] is not None else init
            clk_after = clocks[i] if i < len(clocks) and clocks[i] is not None else None
            spent = (clk_before - clk_after + g["inc"]) if clk_after is not None else None
            phase = "opening" if i // 2 + 1 <= 12 else ("endgame" if nonpawn(board) <= 26 else "middlegame")
            ba = board.copy()
            ba.push(mv)
            m = dict(key=key, ply=i, moveno=i // 2 + 1, before=before, after=after, loss=max(0, before - after),
                     clk=clk_before, frac=clk_before / init if init else None, spent=spent, phase=phase,
                     bucket=bucket(g), best=pl[i]["best"], played=mv.uci(),
                     motif=None, opp_prev_loss=None)
            if m["loss"] >= 15:
                m["motif"] = motif(ba, pl[i + 1]["best"], pl[i + 1].get("mate"), me_white)
            # did the opponent just blunder (opportunity)?
            if i >= 1:
                m["opp_prev_loss"] = wp(sgn * pl[i]["cp"]) - wp(sgn * pl[i - 1]["cp"])
            game_moves.append(m)
        board.push_san(g["sans"][i])
        cur = wp(sgn * pl[i + 1]["cp"])
        if i >= 1:
            prev = wp(sgn * pl[i]["cp"])
            if cur >= 75 and prev >= 75:
                reached_win = True
            if cur <= 25 and prev <= 25:
                reached_lost = True
    moves.extend(game_moves)
    # decisive error: biggest drop among my moves made while not lost (before >= 30)
    dec = None
    if g["score"] < 1:
        cands = [m for m in game_moves if m["before"] >= 30 and m["loss"] >= 15]
        if cands:
            dec = max(cands, key=lambda m: m["loss"])
    eval15 = wp(sgn * pl[30]["cp"]) if len(pl) > 30 else None
    eval10 = wp(sgn * pl[20]["cp"]) if len(pl) > 20 else None
    final = wp(sgn * pl[-1]["cp"])
    rows.append(dict(key=key, g=g, dec=dec, reached_win=reached_win, reached_lost=reached_lost,
                     eval15=eval15, eval10=eval10, final=final, nmoves=n))

P = lambda x: f"{100 * x:.0f}%"
out = []
pr = lambda *a: out.append(" ".join(str(x) for x in a))

pr("# games analysed", len(rows))
for b in ("rapid 10+0", "rapid 15+10", "blitz"):
    R = [r for r in rows if bucket(r["g"]) == b]
    if not R:
        continue
    pr(f"\n## {b} — {len(R)} games")
    sc = st.mean(r["g"]["score"] for r in R)
    exp = st.mean(1 / (1 + 10 ** ((r["g"]["opp"] - r["g"]["rating"]) / 400)) for r in R if r["g"]["opp"] and r["g"]["rating"])
    pr(f"score {P(sc)} vs expected {P(exp)}")
    M = [m for m in moves if m["bucket"] == b]
    und = [m for m in M if 25 <= m["before"] <= 75]
    ahead = [m for m in M if m["before"] > 75 and m["before"] < 97]
    pr(f"blunder rate (≥15 win% lost) per move: undecided {P(sum(m['loss'] >= 15 for m in und) / len(und))} "
       f"({len(und)} moves), when ahead {P(sum(m['loss'] >= 15 for m in ahead) / max(1, len(ahead)))}")
    per_game = [sum(1 for m in M if m["key"] == r["key"] and m["loss"] >= 15 and m["before"] >= 25) for r in R]
    pr(f"blunders per game (not already lost): mean {st.mean(per_game):.2f}; games with 0: {P(sum(x == 0 for x in per_game) / len(R))}")
    # avg win% loss per phase
    for ph in ("opening", "middlegame", "endgame"):
        X = [m for m in M if m["phase"] == ph and 3 < m["before"] < 97]
        if X:
            pr(f"  {ph}: {len(X)} moves, avg win% lost/move {st.mean(m['loss'] for m in X):.2f}, "
               f"blunder rate {P(sum(m['loss'] >= 15 for m in X) / len(X))}")
    lost = [r for r in R if r["g"]["score"] < 1]
    L = [r for r in R if r["g"]["score"] == 0]
    pr(f"losses {len(L)}: on time {P(sum(r['g']['termination'] == 'time' for r in L) / len(L))}, "
       f"on time while not lost (final wp>=40) {sum(r['g']['termination'] == 'time' and r['final'] >= 40 for r in L)}")
    W = [r for r in R if r["reached_win"]]
    pr(f"conversion: reached ≥+3 (wp≥75, 2 plies) in {len(W)} games → won {P(sum(r['g']['score'] == 1 for r in W) / len(W))}, "
       f"drew {P(sum(r['g']['score'] == .5 for r in W) / len(W))}, lost {P(sum(r['g']['score'] == 0 for r in W) / len(W))}")
    Lo = [r for r in R if r["reached_lost"]]
    pr(f"defence: reached ≤-3 in {len(Lo)} games → saved (draw/win) {P(sum(r['g']['score'] >= .5 for r in Lo) / len(Lo))}")
    E15 = [r["eval15"] for r in R if r["eval15"] is not None]
    E10 = [r["eval10"] for r in R if r["eval10"] is not None]
    pr(f"opening: avg win% after move 10 {st.mean(E10):.1f}, after move 15 {st.mean(E15):.1f}; "
       f"share of games worse than -1.5 (wp<36) after move 10: {P(sum(e < 36 for e in E10) / len(E10))}")
    D = [r["dec"] for r in lost if r["dec"]]
    pr(f"decisive errors found in {len(D)}/{len(lost)} non-won games")
    pr("  phase:", dict(collections.Counter(d["phase"] for d in D).most_common()))
    pr("  motif:", dict(collections.Counter(d["motif"] for d in D).most_common()))
    pr("  move no: median", st.median(d["moveno"] for d in D), "| ≤12:", P(sum(d["moveno"] <= 12 for d in D) / len(D)),
       "13-30:", P(sum(13 <= d["moveno"] <= 30 for d in D) / len(D)), ">30:", P(sum(d["moveno"] > 30 for d in D) / len(D)))
    F = [d for d in D if d["frac"] is not None]
    pr("  clock left at decisive error: <10% of initial", P(sum(d["frac"] < .1 for d in F) / len(F)),
       "| <25%", P(sum(d["frac"] < .25 for d in F) / len(F)))
    Sp = [d["spent"] for d in D if d["spent"] is not None]
    allsp = [m["spent"] for m in M if m["spent"] is not None and m["moveno"] > 8 and 25 <= m["before"] <= 75]
    pr(f"  time spent on decisive error: median {st.median(Sp):.1f}s (all undecided moves after move 8: median {st.median(allsp):.1f}s); "
       f"decisive errors played in <5s: {P(sum(s < 5 for s in Sp) / len(Sp))}")
    opp = [m for m in M if m["opp_prev_loss"] is not None and m["opp_prev_loss"] >= 15 and m["before"] >= 50 and m["before"] < 97]
    pr(f"opportunism: opponent blunders {len(opp)}; I then lost back ≥10 win% in {P(sum(m['loss'] >= 10 for m in opp) / len(opp))}")
    # time usage
    clk20 = [m["frac"] for m in M if m["moveno"] == 20 and m["frac"] is not None]
    clk30 = [m["frac"] for m in M if m["moveno"] == 30 and m["frac"] is not None]
    if clk20:
        pr(f"clock left at move 20: median {P(st.median(clk20))}; at move 30: median {P(st.median(clk30))}")
    first = [m["spent"] for m in M if m["moveno"] <= 12 and m["spent"] is not None]
    pr(f"time spent on moves 1-12: median {st.median(first):.1f}s")
    # blunder rate by clock
    for lo, hi in ((.5, 1.01), (.25, .5), (.1, .25), (0, .1)):
        X = [m for m in und if m["frac"] is not None and lo <= m["frac"] < hi]
        if X:
            pr(f"  undecided blunder rate with {int(lo*100)}-{int(min(hi,1)*100)}% clock: {P(sum(m['loss'] >= 15 for m in X) / len(X))} ({len(X)})")
    # fast moves
    fast = [m for m in und if m["spent"] is not None and m["spent"] < 5 and m["moveno"] > 10]
    slow = [m for m in und if m["spent"] is not None and m["spent"] >= 5 and m["moveno"] > 10]
    pr(f"undecided moves after move 10: <5s blunder rate {P(sum(m['loss'] >= 15 for m in fast) / len(fast))} ({len(fast)}), "
       f"≥5s {P(sum(m['loss'] >= 15 for m in slow) / len(slow))} ({len(slow)})")

# sessions / tilt (all speeds, chronologically)
pr("\n## sessions and tilt (all games)")
G = sorted((r["g"] for r in rows), key=lambda g: g["ts"])
prev = None
after_loss, after_win, first_game, sess_len, cur = [], [], [], [], 0
streak_after = collections.defaultdict(list)
losses_in_row = 0
for g in G:
    if prev and g["ts"] - prev["end"] < 20 * 60:
        cur += 1
        (after_loss if prev["score"] == 0 else after_win if prev["score"] == 1 else []).append(g["score"])
        streak_after[min(losses_in_row, 3)].append(g["score"])
    else:
        if cur:
            sess_len.append(cur)
        cur = 1
        first_game.append(g["score"])
        losses_in_row = 0
    losses_in_row = losses_in_row + 1 if g["score"] == 0 else 0
    prev = g
sess_len.append(cur)
pr(f"sessions {len(sess_len)}: median {st.median(sess_len)} games, mean {st.mean(sess_len):.1f}, ≥10 games: {sum(s >= 10 for s in sess_len)}")
pr(f"score: first game of a session {P(st.mean(first_game))} ({len(first_game)}), after a win {P(st.mean(after_win))} ({len(after_win)}), after a loss {P(st.mean(after_loss))} ({len(after_loss)})")
for k in sorted(streak_after):
    pr(f"  after {k}{'+' if k == 3 else ''} losses in a row: {P(st.mean(streak_after[k]))} ({len(streak_after[k])})")
by_idx = collections.defaultdict(list)
# score by game index in session
prev = None; idx = 0
for g in G:
    idx = idx + 1 if prev and g["ts"] - prev["end"] < 20 * 60 else 1
    by_idx[min(idx, 8)].append(g["score"]); prev = g
pr("score by game number in session:", {k: f"{P(st.mean(v))} ({len(v)})" for k, v in sorted(by_idx.items())})
hours = collections.defaultdict(list)
for g in G:
    h = datetime.datetime.fromtimestamp(g["ts"]).hour
    hours["late (22h-2h)" if h >= 22 or h < 2 else "day"].append(g["score"])
pr("score by hour:", {k: f"{P(st.mean(v))} ({len(v)})" for k, v in hours.items()})

# openings by points lost (rapid only)
pr("\n## openings (rapid+blitz): avg win% after move 12, by opening family, ≥15 games")
fam = collections.defaultdict(list)
for r in rows:
    pl = evals[r["key"]]
    g = r["g"]
    if len(pl) > 24:
        name = g["opening"].replace("-", " ").split(":")[0]
        name = " ".join(name.split()[:2])
        fam[(g["color"], name)].append((wp((1 if g["color"] == "w" else -1) * pl[24]["cp"]), g["score"]))
for k, v in sorted(fam.items(), key=lambda kv: st.mean(x[0] for x in kv[1])):
    if len(v) >= 15:
        pr(f"  {k[0]} {k[1]}: {len(v)} games, wp after move 12 {st.mean(x[0] for x in v):.0f}, score {P(st.mean(x[1] for x in v))}")

print("\n".join(out))
json.dump({"rows": [{k: v for k, v in r.items() if k != "g"} | {"g": {k: r['g'][k] for k in ('source', 'id', 'speed', 'score', 'termination', 'ts', 'rating', 'opp', 'color', 'opening')}} for r in rows]},
          open(f"{S}/report_rows.json", "w"))

# rating trend per month and source/speed (last game of the month)
print("\n## rating by month (last game)")
last = {}
for r in sorted(rows, key=lambda r: r["g"]["ts"]):
    g = r["g"]
    m = datetime.datetime.fromtimestamp(g["ts"]).strftime("%Y-%m")
    last[(g["source"], bucket(g), m)] = (g["rating"], last.get((g["source"], bucket(g), m), (0, 0))[1] + 1)
for k in sorted(last, key=lambda k: (k[0], k[1], k[2])):
    print(" ", k, last[k])
# all my blunders (not already lost) by motif and speed
print("\n## all blunders (before>=25) by motif")
for b in ("rapid 10+0", "rapid 15+10", "blitz"):
    X = [m for m in moves if m["bucket"] == b and m["loss"] >= 15 and m["before"] >= 25]
    print(" ", b, len(X), dict(collections.Counter(m["motif"] for m in X).most_common()))
