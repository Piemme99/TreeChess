import { COLOURS } from './theme';

/** La position qu'on analyse, ouverte dans Lichess (../domain/lichessLink.ts). Jamais pendant que le joueur cherche : le moteur y donne la réponse. */
export function LichessLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="shrink-0 self-start whitespace-nowrap rounded-lg py-0.5 text-[13px] font-semibold leading-5 underline underline-offset-4 focus-visible:outline-2" style={{ color: COLOURS.leaf }}>
      Open in Lichess ↗
    </a>
  );
}
