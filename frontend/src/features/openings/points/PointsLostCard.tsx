import { COLOURS, raised } from '../workshop/theme';
import { ReasonBoxes } from './ReasonBoxes';
import { useLostGames } from './useLostGames';

/** La varicelle, en haut de Home : où le joueur perd ses points. Rien sans partie sérieuse perdue et analysée. */
export function PointsLostCard() {
  const { loaded, failed, lost, serious, analysed, notWon } = useLostGames();
  // Les cases vides tiennent la place le temps de la lecture : ce qui est dessous ne bouge pas.
  if (loaded && !failed && !lost.length) return null;
  const spared = notWon - lost.length;
  const facts = [
    analysed < serious ? `${analysed} of your last ${serious} serious games read so far` : `Your last ${serious} serious games`,
    `${notWon} not won`,
    spared > 0 && `${spared} ${spared === 1 ? 'draw' : 'draws'} left out: you were never better`,
  ];
  return (
    <section className="flex flex-col gap-3 rounded-3xl p-5" style={raised(false)}>
      <div>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em]">Where you lose points</h1>
        <p role="status" className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
          {failed ? 'Your games could not be read. Reload the page to try again.' : loaded ? facts.filter(Boolean).join(' · ') : 'Reading your games…'}
        </p>
      </div>
      {!failed && <ReasonBoxes lost={lost} loading={!loaded} />}
    </section>
  );
}
