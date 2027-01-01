import { useLocation } from 'react-router';
import { PageHeader } from './PageHeader';
import { TaskBar } from './Task';
import { COLOURS, FONT_FAMILY } from './theme';

const TASKS: Record<string, string> = { review: 'Review', practice: 'Practice', check: 'Check', weak: 'Weak opening', gap: 'Gaps', points: 'Where you lose points' };

/** Ce qui s'affiche pendant que la page et les parties du joueur se chargent : l'en-tête (ou la barre de la tâche) déjà là, la forme de l'écran. */
export function PageSkeleton() {
  const { pathname, search } = useLocation();
  const task = TASKS[new URLSearchParams(search).get('task') ?? pathname.split('/').at(-1)!];
  return (
    <div className="min-h-screen" style={{ fontFamily: FONT_FAMILY, background: COLOURS.cream, color: COLOURS.leaf }} aria-busy="true">
      {task ? <TaskBar title={task} /> : <PageHeader />}
      <main className="mx-auto grid max-w-[100rem] gap-5 px-4 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="h-[60vh] animate-pulse rounded-3xl lg:h-[calc(100vh-11rem)]" style={{ background: COLOURS.paper }} />
        <div className="hidden flex-col gap-4 lg:flex">
          <div className="h-10 w-2/3 animate-pulse rounded-xl" style={{ background: COLOURS.sand }} />
          <div className="aspect-square w-full animate-pulse rounded-[18px]" style={{ background: COLOURS.sand }} />
        </div>
        <p className="text-[14px] font-semibold lg:col-span-2" style={{ color: COLOURS.leafSoft }}>
          Loading your games…
        </p>
      </main>
    </div>
  );
}
