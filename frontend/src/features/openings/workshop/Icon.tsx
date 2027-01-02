const PATHS = {
  book: 'M12 6.5C9.5 5 6.5 4.5 3 5v13.5c3.5-.5 6.5 0 9 1.5 2.5-1.5 5.5-2 9-1.5V5c-3.5-.5-6.5 0-9 1.5ZM12 6.5V20',
  pawn: 'M12 4a3.2 3.2 0 0 1 2 5.7c.3 3 1.3 5 3 6.8H7c1.7-1.8 2.7-3.8 3-6.8A3.2 3.2 0 0 1 12 4ZM6 20h12',
  bolt: 'M13 3 5 13.5h6L10 21l9-11h-6.5L13 3Z',
  mate: 'M9.5 4 7 20M17 4l-2.5 16M4.5 9h16M3.5 15h16',
  clock: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.5V12l3 2',
  gap: 'M3 12h5M16 12h5M10 8v8M14 8v8',
  check: 'M5 12.5 10 17.5 19.5 7',
  trend: 'M3 7l6 6 4-4 8 8M21 11v6h-6',
  repeat: 'M4 11a8 8 0 0 1 14-4.5L20 9M20 4v5h-5M20 13a8 8 0 0 1-14 4.5L4 15M4 20v-5h5',
} as const;

export type IconName = keyof typeof PATHS;

/** Un picto à côté d'un mot, de la taille du texte : le mot est écrit, le lecteur d'écran n'a que lui. */
export function Icon({ name, colour = 'currentColor' }: { name: IconName; colour?: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.15em] shrink-0" fill="none" stroke={colour} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
