import math
import chess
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


