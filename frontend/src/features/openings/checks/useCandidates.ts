import { Chess } from 'chess.js';
import { useMemo } from 'react';
import { uciToSan, type Evaluation } from '../domain/diagnosis';
import { judgeAmong, judgeMove, type Judgement } from '../domain/judgement';
import type { Side } from '../domain/playedGame';
import { repertoireMovesAt, type Repertoire } from '../domain/repertoire';
import { useEngineFailed, useEvaluations } from '../services/engine';
import { recommendedMove, type Recommendation } from './recommended';
import type { Explored } from './useBuilder';
import { useExplorerAt } from './useExplorerAt';

export const ENGINE_DEPTH = 14;
// Peu de suggestions : trois coups des forts joueurs, le coup du moteur et les siens suffisent à choisir.
const MAX_CANDIDATES = 3;
const MAX_REPLIES = 4;
const MAX_OWN = 3;
// En se promenant sur l'arbre, on regarde au lieu de choisir : la liste va plus loin, comme sur Lichess.
const MAX_EXPLORED = 6;
// Une réponse adverse plus rare que ça à ton niveau ne vaut pas une ligne ; on peut toujours la jouer.
const MIN_REPLY_SHARE = 0.05;
const MIN_EXPLORED_SHARE = 0.01;

export interface Candidate {
  san: string;
  /** Part des parties du niveau du joueur ; absente quand l'explorateur ne connaît pas le coup. */
  share?: number;
  /** Score du joueur dans ces parties. */
  score?: number;
  /** Parties du joueur où ce coup a suivi. */
  mine: number;
  /** Son score dans ces parties, de 0 à 1. */
  mineScore?: number;
  /** Évaluation après le coup, centipions des Blancs ; absente tant que le moteur n'a pas répondu. */
  cp?: number;
  judgement: Judgement | null;
  engine: boolean;
}

export interface Candidates {
  rows: Candidate[];
  /** Les coups du joueur que le moteur juge coûteux : pas suggérés, mais jouables sur l'échiquier. */
  costly: Candidate[];
  /** Ce que vaut la position courante et le coup que jouerait le moteur. */
  here?: Evaluation & { san: string | null };
  /** Ce que vaut la position : au trait du joueur, avec le meilleur coup du tableau, le même chiffre que sa ligne. */
  value?: Evaluation;
  /** Le coup à jouer, le même pour la ligne orange du tableau et la flèche orange ; absent tant que tout n'est pas arrivé. */
  recommended?: Recommendation;
  explorer: 'missing' | 'asking' | 'failed' | 'sign-in' | 'ready';
  /** D'où viennent les statistiques : les forts joueurs (coups du joueur) ou son niveau (réponses adverses). */
  pool: 'strong' | 'level';
}

const afterMove = (fen: string, san: string) => {
  const chess = new Chess(fen);
  chess.move(san);
  return chess.fen();
};

/** Les coups entre lesquels choisir depuis la position courante, avec tout ce qui aide à choisir. */
export function useCandidates(builder: Explored, repertoire: Repertoire, { enabled = true, exploring = false, avoid }: { enabled?: boolean; exploring?: boolean; /** Les coups joués en partie qui ont posé la question. */ avoid?: readonly string[] } = {}): Candidates {
  const { fen, playerToMove, mine } = builder;
  const side = builder.origin.side;
  // Ses propres coups se choisissent sur ce que jouent les forts joueurs ; les réponses adverses à préparer
  // sont celles des joueurs de son niveau et un peu au-dessus : ceux contre qui il veut se préparer.
  const pool = playerToMove ? 'strong' : 'level';
  const explorer = useExplorerAt(fen, playerToMove ? 'strong' : 'lichess', enabled);

  const hereFens = useMemo(() => [fen], [fen]);
  const here = useEvaluations(hereFens, ENGINE_DEPTH, enabled).get(fen);
  const engineSan = playerToMove ? uciToSan(fen, here?.best) : null;

  const stats = typeof explorer === 'object' ? explorer : null;
  const base = useMemo(() => {
    const total = stats ? stats.white + stats.draws + stats.black : 0;
    const known = stats?.moves ?? [];
    const listed = exploring
      ? known.filter((move) => (move.white + move.draws + move.black) / total >= MIN_EXPLORED_SHARE).slice(0, MAX_EXPLORED)
      : playerToMove
      ? known.slice(0, MAX_CANDIDATES)
      : known.filter((move) => (move.white + move.draws + move.black) / total >= MIN_REPLY_SHARE).slice(0, MAX_REPLIES);
    const sans = [...listed.map((move) => move.san)];
    // Son répertoire, même rare et jamais joué : c'est le premier coup à recommander.
    if (playerToMove) for (const { san } of repertoireMovesAt(repertoire, fen)) if (!sans.includes(san)) sans.push(san);
    // Ses propres coups les plus joués seulement : une ligne par coup rencontré une fois noierait le choix.
    const habits = [...mine.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_OWN).map(([san]) => san);
    for (const san of habits) if (!sans.includes(san)) sans.push(san);
    // La réponse de la partie qui a soulevé la question figure toujours au tableau.
    const reply = builder.origin.reply;
    if (reply && builder.path.length === builder.start.length && !sans.includes(reply)) sans.push(reply);
    if (engineSan && !sans.includes(engineSan)) sans.push(engineSan);
    return sans.map((san) => {
      const stats = known.find((move) => move.san === san);
      const games = stats ? stats.white + stats.draws + stats.black : 0;
      const wins = stats ? (side === 'w' ? stats.white : stats.black) : 0;
      return {
        san,
        share: stats ? games / total : undefined,
        score: stats ? (wins + stats.draws / 2) / games : undefined,
        mine: mine.get(san) ?? 0,
        mineScore: mine.get(san) ? (builder.minePoints.get(san) ?? 0) / mine.get(san)! : undefined,
        engine: san === engineSan,
        fen: afterMove(fen, san),
      };
    });
  }, [stats, repertoire, playerToMove, exploring, mine, engineSan, side, fen, builder.origin.reply, builder.path.length, builder.start.length, builder.minePoints]);

  const fens = useMemo(() => base.map((row) => row.fen), [base]);
  const evaluations = useEvaluations(fens, ENGINE_DEPTH, enabled);
  const engineFailed = useEngineFailed();
  const mover: Side = playerToMove ? side : side === 'w' ? 'b' : 'w';

  const known = base.flatMap((row) => evaluations.get(row.fen)?.cp ?? []);
  // Sans le coup du moteur, le meilleur du tableau ne dit pas encore ce que vaut la position : on ne marque rien.
  const engineKnown = base.some((row) => row.engine && evaluations.has(row.fen));
  const judge = (cp: number) => {
    // Le nuage de Lichess seul peut ne jamais donner le coup du moteur : une gaffe se marque quand même.
    const byPosition = !playerToMove || (engineFailed && !engineKnown);
    // Le tableau des réponses adverses n'a pas le coup du moteur : elles se jugent sur la position.
    if (byPosition) return here ? judgeMove(here.cp, cp, mover) : null;
    return engineKnown ? judgeAmong(cp, known, mover) : null;
  };
  const evaluated = base.map(({ fen: after, ...row }): Candidate => {
    const cp = evaluations.get(after)?.cp;
    return { ...row, cp, judgement: cp === undefined ? null : judge(cp) };
  });
  // Le badge « engine » suit la colonne : le meilleur coup du tableau, ex aequo compris. Le coup proposé par
  // l'analyse de la position seule pouvait contredire les évaluations affichées, calculées coup par coup.
  const forMover = (cp: number) => (mover === 'w' ? cp : -cp);
  const scored = evaluated.filter((row) => row.cp !== undefined);
  const top = playerToMove && scored.length === evaluated.length && scored.length > 0 ? Math.max(...scored.map((row) => forMover(row.cp!))) : undefined;
  const all = evaluated.map((row) => ({ ...row, engine: top === undefined ? row.engine : forMover(row.cp!) >= top - 5 }));
  // On ne recommande pas un coup moyen ou mauvais ; l'adversaire, lui, peut jouer ce qu'il veut.
  const costly = playerToMove ? all.filter((row) => row.judgement) : [];
  const engineRow = playerToMove ? all.findIndex((row) => row.engine && row.cp !== undefined && !costly.includes(row)) : -1;
  const engineAfter = engineRow >= 0 ? evaluations.get(base[engineRow].fen) : undefined;
  const rows = all.filter((row) => !costly.includes(row));
  // Une fois tout arrivé seulement : un orange qui saute d'un coup à l'autre ne recommande rien.
  const settled = explorer !== undefined && here !== undefined && all.every((row) => row.cp !== undefined);
  const planned = new Set(repertoireMovesAt(repertoire, fen).map((move) => move.san));
  return {
    rows,
    recommended: playerToMove && settled ? recommendedMove(rows, side, planned, avoid) : undefined,
    costly,
    here: here && { ...here, san: engineSan },
    // Un mat se compte depuis la position elle-même : après le meilleur coup, il aurait un coup de moins.
    value: (engineAfter?.mate === undefined ? engineAfter : here) ?? engineAfter ?? here,
    explorer: explorer === undefined ? 'asking' : typeof explorer === 'string' ? explorer : 'ready',
    pool,
  };
}
