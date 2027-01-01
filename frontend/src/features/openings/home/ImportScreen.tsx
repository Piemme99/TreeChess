import { motion } from 'framer-motion';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { lichessSignInUrl } from '../services/explorer';
import type { ImportState } from '../source/useGameSource';
import { PageHeader } from '../workshop/PageHeader';
import { Icon, type IconName } from '../workshop/Icon';
import { COLOURS, FONT_FAMILY, raised, REPERTOIRE, SPRING } from '../workshop/theme';

// Ce que l'application fait une fois les parties là : un visiteur ne le devine pas du titre.
const PROMISES: { icon: IconName; text: string }[] = [
  { icon: 'trend', text: 'See where you lose points' },
  { icon: 'check', text: 'Check each new game' },
  { icon: 'repeat', text: 'Remember your moves' },
];

/** Sans compte Lichess (DECISIONS.md, « Import », écran 1) : se connecter, ou essayer sur les parties d'un joueur exemple. */
export function SignInScreen({ onDemo }: { onDemo: () => void }) {
  // Lichess renvoie ici, avec ?error=…, une connexion refusée ou échouée.
  const [params] = useSearchParams();
  return (
    <Card title="Build your repertoire from your games">
      <ul className="flex flex-col gap-2">
        {PROMISES.map(({ icon, text }) => (
          <li key={icon} className="flex items-center gap-2.5 text-[17px] font-semibold" style={{ color: COLOURS.leaf }}>
            <Icon name={icon} colour={REPERTOIRE} />
            {text}
          </li>
        ))}
      </ul>
      {params.get('deleted') && (
        <p role="status" className="font-semibold" style={{ color: COLOURS.leaf }}>
          ✓ Account deleted
        </p>
      )}
      {params.get('error') && (
        <p role="alert" className="font-semibold" style={{ color: COLOURS.terracotta }}>
          Sign-in failed. Try again.
        </p>
      )}
      <a href={lichessSignInUrl()} className="self-start rounded-full px-6 py-2.5 text-[16px] font-bold focus-visible:outline-2" style={raised(true)}>
        Sign in with Lichess
      </a>
      <button type="button" onClick={onDemo} className="self-start py-1 text-[15px] font-semibold underline underline-offset-4 focus-visible:outline-2" style={{ color: COLOURS.leafSoft }}>
        Try a sample player
      </button>
      <p className="text-[13px]">Lichess + Chess.com · blitz, rapid, classical</p>
    </Card>
  );
}

/** Compte Lichess connecté (écrans 2 et 3) : lancer l'import, puis le voir avancer ; le serveur continue sans la page. */
export function ImportScreen({ username, state, onImport }: { username: string; state: ImportState; onImport: (chesscom: string) => Promise<void> }) {
  const running = state.status === 'running';
  // Vérifier le compte Chess.com prend un instant : le bouton le dit, et un second appui ne relance rien.
  const [starting, setStarting] = useState(false);
  const start = async () => {
    setStarting(true);
    await onImport(chesscom.trim());
    setStarting(false);
  };
  const [chesscom, setChesscom] = useState(state.chesscom ?? '');
  return (
    <Card title={running ? 'Importing your games…' : 'Import your games'}>
      {running ? (
        <span role="status" className="flex flex-col gap-2 font-semibold" style={{ color: COLOURS.leaf }}>
          <span className="h-2 overflow-hidden rounded-full" style={{ background: COLOURS.sand }}>
            <motion.span className="block h-full w-1/3 rounded-full" style={{ background: COLOURS.leaf }} animate={{ x: ['-100%', '300%'] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} />
          </span>
          {state.imported.toLocaleString('en-GB')} games · you can leave this page
        </span>
      ) : (
        <>
          <p>
            Lichess · <strong style={{ color: COLOURS.leaf }}>{username}</strong>
          </p>
          <label className="flex flex-col gap-1 font-semibold" style={{ color: COLOURS.leaf }}>
            <span>
              Chess.com username <span className="font-normal" style={{ color: COLOURS.leafSoft }}>(optional)</span>
            </span>
            <input value={chesscom} onChange={(event) => setChesscom(event.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} className="rounded-lg border px-3 py-2 font-normal" style={{ borderColor: COLOURS.sand, background: COLOURS.cream, color: COLOURS.leaf }} />
          </label>
          {state.status === 'failed' && (
            <p role="alert" className="font-semibold" style={{ color: COLOURS.terracotta }}>
              {state.error ?? 'The import stopped. Try again.'}
            </p>
          )}
          <motion.button type="button" onClick={() => void start()} disabled={starting} whileTap={{ scale: 0.97 }} transition={SPRING} className="self-start rounded-full px-6 py-2.5 text-[16px] font-bold focus-visible:outline-2 disabled:opacity-60" style={raised(true)}>
            {starting ? 'Starting…' : state.status === 'failed' ? 'Try again' : 'Import'}
          </motion.button>
        </>
      )}
    </Card>
  );
}

/** Le serveur n'a pas rendu les parties : relire, sans rien réimporter. */
export function LoadFailedScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="min-h-screen" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }}>
      <Card title="Your games did not load">
        <p role="alert">Server not answering. Nothing is lost.</p>
        <button type="button" onClick={onRetry} className="self-start rounded-full px-6 py-2.5 text-[16px] font-bold focus-visible:outline-2" style={raised(true)}>
          Try again
        </button>
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader nav={false} />
      <main className="mx-auto flex max-w-[30rem] flex-col gap-4 px-4 pt-10">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex flex-col gap-4 rounded-3xl p-6 text-[15px]" style={{ ...raised(false), color: COLOURS.leafSoft }}>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em]" style={{ color: COLOURS.leaf }}>
            {title}
          </h1>
          {children}
        </motion.section>
      </main>
    </>
  );
}
