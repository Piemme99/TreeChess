import { Link } from 'react-router';
import { useV2Path } from '../workshop/routes';
import { COLOURS, raised } from '../workshop/theme';
import { ReasonBoxes } from './ReasonBoxes';
import { useLostGames } from './useLostGames';

/** La varicelle sur Home : où le joueur perd ses points, d'un coup d'œil. Rien sans partie sérieuse perdue et analysée. */
export function PointsLostCard() {
  const { loaded, lost, analysed } = useLostGames();
  const page = useV2Path()('points');
  // Les cases vides tiennent la place le temps de la lecture : ce qui est dessous ne bouge pas.
  if (loaded && !lost.length) return null;
  return (
    <section className="flex flex-col gap-3 rounded-3xl p-5" style={raised(false)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em]">Where you lose points</h2>
        <Link to={page} className="text-[14px] font-bold underline underline-offset-4 focus-visible:outline-2">
          See the games →
        </Link>
        <p className="w-full text-[14px]" style={{ color: COLOURS.leafSoft }}>
          {loaded ? `${lost.length} of your last ${analysed} serious games` : 'Reading your games…'}
        </p>
      </div>
      <ReasonBoxes lost={lost} compact />
    </section>
  );
}
