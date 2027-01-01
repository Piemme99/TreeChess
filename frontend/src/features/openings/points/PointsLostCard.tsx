import { useSearchParams } from 'react-router';
import { COLOURS, raised } from '../workshop/theme';
import { LostGamePreview } from './LostGamePreview';
import { ReasonBoxes } from './ReasonBoxes';
import { useAddressed } from './useAddressed';
import { useLostGames } from './useLostGames';

/** La varicelle, en haut de Home : où le joueur perd ses points. Rien sans partie sérieuse perdue et analysée. */
export function PointsLostCard() {
  const { addressed, mark } = useAddressed();
  // Dans l'adresse : revenir du Repertoire retrouve la partie ouverte.
  const [params, setParams] = useSearchParams();
  const { loaded, failed, lost, serious, analysed, notWon } = useLostGames();
  // Les cases vides tiennent la place le temps de la lecture : ce qui est dessous ne bouge pas.
  if (loaded && !failed && !lost.length) return null;
  const shown = lost.find(({ game }) => game.key === params.get('game'));
  const show = (key: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (key) next.set('game', key);
        else next.delete('game');
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const spared = notWon - lost.length;
  const facts = [
    analysed < serious ? `${analysed} of your last ${serious} serious games read so far` : `Your last ${serious} serious games`,
    `${notWon} not won`,
    spared > 0 && `${spared} ${spared === 1 ? 'draw' : 'draws'} left out: you were never better`,
  ];
  return (
    <section className="@container flex flex-col gap-3 rounded-3xl p-5" style={raised(false)}>
      <div>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em]">Where you lose points</h1>
        <p role="status" className="text-[14px]" style={{ color: COLOURS.leafSoft }}>
          {failed ? 'Your games could not be read. Reload the page to try again.' : loaded ? facts.filter(Boolean).join(' · ') : 'Reading your games…'}
        </p>
      </div>
      {!failed && <ReasonBoxes lost={lost} loading={!loaded} addressed={addressed} shown={shown} onShow={(one) => show(one === shown ? null : one.game.key)} />}
      {shown && <LostGamePreview key={shown.game.key} lost={shown} done={shown.game.key in addressed} onDone={(done) => mark(shown.game.key, done)} onClose={() => show(null)} />}
    </section>
  );
}
