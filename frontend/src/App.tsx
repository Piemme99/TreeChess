import { useEffect, lazy, Suspense } from 'react';
import { Navigate, Routes, Route, useLocation, useNavigationType } from 'react-router';
import { PageSkeleton } from './features/openings/workshop/PageSkeleton';
import { useAuthStore } from './stores/authStore';

const OpeningsPage = lazy(() => import('./features/openings').then(m => ({ default: m.OpeningsPage })));
const TreePage = lazy(() => import('./features/openings').then(m => ({ default: m.TreePage })));
const HomePage = lazy(() => import('./features/openings').then(m => ({ default: m.HomePage })));
const ReviewPage = lazy(() => import('./features/openings').then(m => ({ default: m.ReviewPage })));
const PracticePage = lazy(() => import('./features/openings').then(m => ({ default: m.PracticePage })));
const ConvertPage = lazy(() => import('./features/openings').then(m => ({ default: m.ConvertPage })));
const RoadmapPage = lazy(() => import('./features/openings').then(m => ({ default: m.RoadmapPage })));
const PointsLostPrototype = lazy(() => import('./features/openings/points/PointsLostPrototype').then(m => ({ default: m.PointsLostPrototype })));

// La v2 est l'application : publiée sous /v2, et sous /dev pendant le développement (workshop/routes.ts).
const HOME = import.meta.env.DEV ? '/dev/home' : '/v2/home';

/** Une adresse inconnue, ou une page de la v1 supprimée, mène à Home ; l'erreur de connexion Lichess y est dite. */
function ToHome() {
  const { search } = useLocation();
  return <Navigate to={`${HOME}${search}`} replace />;
}

function App() {
  const checkAuth = useAuthStore((s) => s.checkAuth);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const handleUnauthorized = () => {
      useAuthStore.getState().logout();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  // Une page s'ouvre par le haut ; « précédent » laisse le navigateur rendre la position quittée.
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  useEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0);
    // Seul un changement de page remonte : une tâche change aussi son adresse en avançant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const page = (Page: React.ComponentType) => (
    <Suspense fallback={<PageSkeleton />}>
      <Page />
    </Suspense>
  );

  return (
    <div className="app animate-fade-in">
      <Routes>
        <Route path="/v2/home" element={page(HomePage)} />
        <Route path="/v2/tree" element={page(TreePage)} />
        <Route path="/v2/review" element={page(ReviewPage)} />
        <Route path="/v2/practice" element={page(PracticePage)} />
        <Route path="/v2/convert" element={page(ConvertPage)} />
        <Route path="/v2/roadmap" element={page(RoadmapPage)} />
        <Route path="/v2/openings" element={page(OpeningsPage)} />
        {import.meta.env.DEV && (
          <>
            <Route path="/dev/home" element={page(HomePage)} />
            <Route path="/dev/tree" element={page(TreePage)} />
            <Route path="/dev/review" element={page(ReviewPage)} />
            <Route path="/dev/practice" element={page(PracticePage)} />
            <Route path="/dev/convert" element={page(ConvertPage)} />
            <Route path="/dev/roadmap" element={page(RoadmapPage)} />
            <Route path="/dev/points" element={page(PointsLostPrototype)} />
            <Route path="/dev/flame-graph" element={page(OpeningsPage)} />
          </>
        )}
        <Route path="*" element={<ToHome />} />
      </Routes>
    </div>
  );
}

export default App;
