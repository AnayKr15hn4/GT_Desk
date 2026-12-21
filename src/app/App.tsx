import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { ErrorPage } from '@/pages/ErrorPage';
import { NotFoundPage } from '@/pages/NotFound';
import { UpNextPage } from '@/pages/UpNext';
import { startSessionSync } from '@/stores/session';

import { whenIdle } from './idle';
import { Shell } from './Shell';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: true },
    mutations: { retry: 0 },
  },
});

// Follow the saved session; on sign-out, forget account data so the next person doesn't see it.
startSessionSync((event) => {
  if (event === 'SIGNED_OUT') {
    queryClient.removeQueries({ queryKey: ['alarms'] });
    queryClient.removeQueries({ queryKey: ['account'] });
  }
});

// Up next loads with the app; the other pages load in the background (the router keeps the current
// page on screen until the next one is ready, so there's no spinner).
const pages = {
  season: () => import('@/pages/Season'),
  event: () => import('@/pages/Event'),
  alarms: () => import('@/pages/Alarms'),
  settings: () => import('@/pages/Settings'),
};

// Once Up next has settled, fetch the other pages in the background so opening one is instant.
whenIdle(() => Object.values(pages).forEach((load) => void load()), 4000);

const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <UpNextPage /> },
      { path: 'season', lazy: async () => ({ Component: (await pages.season()).SeasonPage }) },
      { path: 'event/:id', lazy: async () => ({ Component: (await pages.event()).EventPage }) },
      { path: 'alarms', lazy: async () => ({ Component: (await pages.alarms()).AlarmsPage }) },
      { path: 'settings', lazy: async () => ({ Component: (await pages.settings()).SettingsPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* Motion follows the computer's reduced-motion setting, like the CSS, GSAP and the maps. */}
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  );
}
