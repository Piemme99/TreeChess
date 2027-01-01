import { COVERAGE_GOAL } from '../domain/gaps';
import { figurineLine } from '../domain/notation';
import type { GapScan } from '../gaps/useGaps';
import { lichessSignInUrl, useExplorerSignIn } from '../services/explorer';
import { TaskDone } from '../workshop/Task';
import { COLOURS, tile } from '../workshop/theme';

/** La fin de Check : ce qui a été réglé, remis à plus tard, ou est revenu, et ce qui reste à trancher. */
export function CheckSummary({ started, settled, skipped, returned, left, errors }: {
  started: boolean;
  settled: number;
  skipped: number;
  returned: number;
  left: number;
  errors: { total: number; named: number };
}) {
  const named = `${errors.named} decisive ${errors.named === 1 ? 'error' : 'errors'} looked at`;
  return (
    <TaskDone title={settled ? `${settled} settled` : errors.named ? named : started || errors.total ? 'Nothing settled' : 'Nothing to settle'}>
      {settled > 0 && errors.named > 0 && <p>{named}</p>}
      {skipped > 0 && <p>{skipped} skipped</p>}
      {returned > 0 && <p>{returned} {returned === 1 ? 'game' : 'games'} left again further on</p>}
      <p>{left ? `${left} still to settle` : 'Play your next games'}</p>
    </TaskDone>
  );
}

/** La fin d'une ouverture faible préparée, avant de passer à la suivante. */
export function PreparedSummary({ moves, line, onNext }: { moves: number; line: readonly string[]; onNext?: () => void }) {
  return (
    <TaskDone title={`${moves} ${moves === 1 ? 'move' : 'moves'} added`} next={onNext && { label: 'Next weak opening', onClick: onNext }}>
      {line.length > 0 && <p style={{ color: COLOURS.leaf }}>{figurineLine(line)}</p>}
    </TaskDone>
  );
}

/** Un trou comblé, avant de passer au suivant. */
export function GapSummary({ moves, line, onNext }: { moves: number; line: readonly string[]; onNext?: () => void }) {
  return (
    <TaskDone title={`${moves} ${moves === 1 ? 'move' : 'moves'} added`} next={onNext && { label: 'Next gap', onClick: onNext }}>
      {line.length > 0 && <p style={{ color: COLOURS.leaf }}>{figurineLine(line)}</p>}
    </TaskDone>
  );
}

/** Avant le premier trou : la recherche en cours, un répertoire sans trou, ou un explorateur muet. */
export function GapsLooking({ scan }: { scan: GapScan }) {
  const signIn = useExplorerSignIn();
  if (scan.done && !scan.gaps.length) {
    return (
      <TaskDone title="No gap">
        <p>All moves above 1 in {Math.round(1 / COVERAGE_GOAL)} answered</p>
      </TaskDone>
    );
  }
  if (scan.unavailable) {
    return (
      <section className="mx-auto mt-6 flex max-w-[30rem] flex-col gap-3 rounded-3xl px-5 py-6 text-[15px]" style={{ background: COLOURS.paper }}>
        <p>Lichess stats not answering</p>
        {!signIn && (
          <button type="button" onClick={scan.retry} className="min-h-12 rounded-full px-5 font-bold focus-visible:outline-2" style={{ ...tile(COLOURS.sand), color: COLOURS.leaf }}>
            Try again
          </button>
        )}
        {signIn && (
          <a href={lichessSignInUrl()} className="grid min-h-12 place-items-center rounded-full px-5 font-bold focus-visible:outline-2" style={{ ...tile(COLOURS.sand), color: COLOURS.leaf }}>
            Sign in with Lichess
          </a>
        )}
      </section>
    );
  }
  return (
    <p role="status" className="mx-auto mt-6 max-w-[30rem] px-1 text-[15px]" style={{ color: COLOURS.leafSoft }}>
      Looking for gaps… {scan.read > 0 && `${scan.read} ${scan.read === 1 ? 'position' : 'positions'}`}
    </p>
  );
}
