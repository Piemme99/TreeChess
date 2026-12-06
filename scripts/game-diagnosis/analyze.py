"""Stockfish pass over games.json: for each position before a move, eval (white POV cp) + best move + short PV.
Writes evals.jsonl (resumable)."""
import json, os, sys
from multiprocessing import Pool
import chess, chess.engine

S = sys.argv[1]
NODES = int(sys.argv[2]) if len(sys.argv) > 2 else 120000
OUT = f"{S}/evals.jsonl"
MATE = 10000


def work(game):
    eng = chess.engine.SimpleEngine.popen_uci(os.path.expanduser("~/.local/bin/stockfish"))
    eng.configure({"Threads": 1, "Hash": 32})
    board = chess.Board()
    plies = []
    try:
        for i in range(len(game["sans"]) + 1):
            if board.is_game_over():
                res = board.result()
                cp = MATE if res == "1-0" else -MATE if res == "0-1" else 0
                plies.append({"cp": cp, "best": None, "pv": []})
                break
            info = eng.analyse(board, chess.engine.Limit(nodes=NODES))
            sc = info["score"].white()
            cp = sc.score(mate_score=MATE)
            pv = [m.uci() for m in info.get("pv", [])[:6]]
            plies.append({"cp": cp, "best": pv[0] if pv else None, "pv": pv,
                          "mate": sc.mate()})
            if i < len(game["sans"]):
                board.push_san(game["sans"][i])
    finally:
        eng.quit()
    return {"key": f'{game["source"]}:{game["id"]}', "plies": plies}


if __name__ == "__main__":
    games = json.load(open(f"{S}/games.json"))
    done = set()
    if os.path.exists(OUT):
        done = {json.loads(l)["key"] for l in open(OUT)}
    todo = [g for g in games if f'{g["source"]}:{g["id"]}' not in done and len(g["sans"]) >= 2]
    print(f"{len(todo)} games to analyse", flush=True)
    with Pool(11) as pool, open(OUT, "a") as f:
        for n, r in enumerate(pool.imap_unordered(work, todo, chunksize=2), 1):
            f.write(json.dumps(r) + "\n")
            if n % 50 == 0:
                f.flush()
                print(n, flush=True)
