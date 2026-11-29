"""Same metrics for 3 groups at 10+0: PMG, his opponents (same games), Lichess 2000-2300 players.
usage: compare.py S"""
import json, math, sys, statistics as st, collections
import chess

S = sys.argv[1]
VAL = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
sys.path.insert(0, f"{S}/scripts")
from report_lib import wp, motif, nonpawn  # noqa


def load_evals(path):
    d = {}
    for l in open(path):
        r = json.loads(l)
        d[r["key"]] = r["plies"]
    return d


def side_moves(g, pl, color):
    me_white = color == "w"
    sgn = 1 if me_white else -1
    board = chess.Board()
    clocks, init = g["clocks"], g["initial"]
    n = min(len(g["sans"]), len(pl) - 1)
    ms = []
    rw = rl = False
    for i in range(n):
        mine = (i % 2 == 0) == me_white
        before, after = wp(sgn * pl[i]["cp"]), wp(sgn * pl[i + 1]["cp"])
        if mine:
            mv = board.parse_san(g["sans"][i])
            cb = clocks[i - 2] if i >= 2 and i - 2 < len(clocks) and clocks[i - 2] is not None else init
            ca = clocks[i] if i < len(clocks) and clocks[i] is not None else None
            m = dict(i=i, no=i // 2 + 1, before=before, loss=max(0, before - after), frac=cb / init,
                     spent=(cb - ca + g["inc"]) if ca is not None else None,
                     phase="opening" if i // 2 + 1 <= 12 else ("endgame" if nonpawn(board) <= 26 else "middlegame"),
                     opp_prev=(before - wp(sgn * pl[i - 1]["cp"])) if i >= 1 else 0, motif=None,
                     best_capture=False)
            if pl[i]["best"]:
                bm = chess.Move.from_uci(pl[i]["best"])
                m["best_capture"] = board.is_capture(bm)
                m["played_best"] = bm == mv
            if m["loss"] >= 15:
                ba = board.copy(); ba.push(mv)
                m["motif"] = motif(ba, pl[i + 1]["best"], pl[i + 1].get("mate"), me_white)
            ms.append(m)
        board.push_san(g["sans"][i])
        if i >= 1:
            a, b = wp(sgn * pl[i + 1]["cp"]), wp(sgn * pl[i]["cp"])
            rw |= a >= 75 and b >= 75
            rl |= a <= 25 and b <= 25
    score = g["score"] if color == g["color"] else 1 - g["score"]
    return ms, rw, rl, score, wp(sgn * pl[20]["cp"]) if len(pl) > 20 else None


def metrics(samples, label):
    """samples: list of (game, plies, color)"""
    M, games = [], []
    for g, pl, color in samples:
        ms, rw, rl, score, e10 = side_moves(g, pl, color)
        M.extend(ms)
        lost_on_time = score == 0 and g["termination"] == "time"
        dec = None
        if score < 1:
            c = [m for m in ms if m["before"] >= 30 and m["loss"] >= 15]
            dec = max(c, key=lambda m: m["loss"]) if c else None
        games.append(dict(rw=rw, rl=rl, score=score, e10=e10, time=lost_on_time, dec=dec,
                          nbl=sum(1 for m in ms if m["loss"] >= 15 and m["before"] >= 25)))
    P = lambda x: f"{100 * x:.1f}%"
    r = collections.OrderedDict()
    r["games"] = len(games)
    und = [m for m in M if 25 <= m["before"] <= 75]
    ahead = [m for m in M if 75 < m["before"] < 97]
    r["blunders/game (not lost)"] = f'{st.mean(g["nbl"] for g in games):.2f}'
    r["blunder rate, undecided"] = P(sum(m["loss"] >= 15 for m in und) / len(und))
    r["blunder rate, ahead"] = P(sum(m["loss"] >= 15 for m in ahead) / len(ahead))
    for ph in ("opening", "middlegame", "endgame"):
        X = [m for m in M if m["phase"] == ph and 3 < m["before"] < 97]
        r[f"win% lost/move {ph}"] = f'{st.mean(m["loss"] for m in X):.2f}'
    W = [g for g in games if g["rw"]]
    r["reached ≥+3"] = P(len(W) / len(games))
    r["  → won"] = P(sum(g["score"] == 1 for g in W) / len(W))
    r["  → lost"] = P(sum(g["score"] == 0 for g in W) / len(W))
    L = [g for g in games if g["rl"]]
    r["reached ≤-3 → saved"] = P(sum(g["score"] >= .5 for g in L) / len(L))
    opp = [m for m in M if m["opp_prev"] >= 15 and 50 <= m["before"] < 97]
    r["after opp blunder: give ≥10 back"] = P(sum(m["loss"] >= 10 for m in opp) / len(opp))
    oppc = [m for m in opp if m["best_capture"]]
    r["after opp blunder, best=capture: not played"] = P(sum(not m.get("played_best") for m in oppc) / max(1, len(oppc)))
    mid = [m for m in und if 15 <= m["no"] <= 40]
    for lo, hi in ((.5, 1.01), (.25, .5), (0, .25)):
        X = [m for m in mid if lo <= m["frac"] < hi]
        r[f"blunder rate mv15-40 clock {int(lo*100)}-{int(min(hi,1)*100)}%"] = P(sum(m["loss"] >= 15 for m in X) / max(1, len(X))) + f" (n={len(X)})"
    for no in (12, 20, 30):
        X = [m["frac"] for m in M if m["no"] == no]
        r[f"clock left at move {no}"] = P(st.median(X))
    sp = [m["spent"] for m in M if m["no"] <= 12 and m["spent"] is not None]
    r["median s/move, moves 1-12"] = f"{st.median(sp):.1f}"
    sp = [m["spent"] for m in und if 13 <= m["no"] <= 30 and m["spent"] is not None]
    r["median s/move, moves 13-30 undecided"] = f"{st.median(sp):.1f}"
    fast = [m for m in und if m["no"] > 12 and m["spent"] is not None and m["spent"] < 3]
    r["share of undecided moves after 12 in <3s"] = P(len(fast) / len([m for m in und if m["no"] > 12 and m["spent"] is not None]))
    E = [g["e10"] for g in games if g["e10"] is not None]
    r["win% after move 10"] = f"{st.mean(E):.1f}"
    Lg = [g for g in games if g["score"] == 0]
    r["losses on time / losses"] = P(sum(g["time"] for g in Lg) / len(Lg))
    D = [g["dec"] for g in games if g["dec"]]
    for ph in ("opening", "middlegame", "endgame"):
        r[f"decisive error in {ph}"] = P(sum(d["phase"] == ph for d in D) / len(D))
    allb = [m for m in M if m["loss"] >= 15 and m["before"] >= 25]
    per100 = lambda pred: f"{100 * sum(1 for m in allb if pred(m['motif'])) / len(M) * 1:.2f}"
    n = len(M)
    for mt in ("hanging piece", "fork / double attack", "capture (exchange tactic)", "piece taken by a smaller one",
               "mate threat", "check (king attack)", "hanging pawn", "quiet move / positional"):
        r[f"per 100 moves: {mt}"] = f"{100 * sum(1 for m in allb if m['motif'] == mt) / n:.2f}"
    return label, r


if __name__ == "__main__":
    mine = json.load(open(f"{S}/games.json"))
    ev = load_evals(f"{S}/evals.jsonl")
    pm, op = [], []
    for g in mine:
        if g["speed"] == "rapid" and g["initial"] == 600 and g["inc"] == 0:
            pl = ev.get(f'{g["source"]}:{g["id"]}')
            if pl and len(pl) > 3:
                pm.append((g, pl, g["color"]))
                op.append((g, pl, "b" if g["color"] == "w" else "w"))
    groups = [metrics(pm, "PMG 10+0"), metrics(op, "his opponents")]
    tg = json.load(open(f"{S}/bench/games.json"))
    tev = load_evals(f"{S}/bench/evals.jsonl")
    ts = []
    for g in tg:
        pl = tev.get(f'{g["source"]}:{g["id"]}')
        if pl and len(pl) > 3:
            ts.append((g, pl, "w")); ts.append((g, pl, "b"))
    groups.append(metrics(ts, "Lichess 2000-2300"))
    keys = list(groups[0][1].keys())
    print(f'{"metric":48}' + "".join(f"{lbl:>22}" for lbl, _ in groups))
    for k in keys:
        print(f"{k:48}" + "".join(f"{str(r.get(k)):>22}" for _, r in groups))
