import { createBrowserRouter } from 'react-router';

import { paths } from '@/shared/config/paths';

import { RouteErrorPage } from '../errors/RouteErrorPage';
import { AppLayout } from '../layout/AppLayout';

/** Every route, each page loaded on demand. Sign-in sits outside the shell. */
export const router = createBrowserRouter([
  {
    path: paths.signIn,
    errorElement: <RouteErrorPage />,
    lazy: async () => ({ Component: (await import('@/pages/sign-in/SignInPage')).SignInPage }),
  },
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: paths.dashboard, lazy: async () => ({ Component: (await import('@/pages/dashboard/DashboardPage')).DashboardPage }) },
      { path: paths.checklist, lazy: async () => ({ Component: (await import('@/pages/checklist/ChecklistPage')).ChecklistPage }) },
      { path: paths.task, lazy: async () => ({ Component: (await import('@/pages/task/TaskPage')).TaskPage }) },
      { path: paths.reconciliations, lazy: async () => ({ Component: (await import('@/pages/reconciliations/ReconciliationsPage')).ReconciliationsPage }) },
      { path: paths.setup, lazy: async () => ({ Component: (await import('@/pages/setup/SetupPage')).SetupPage }) },
      { path: paths.template, lazy: async () => ({ Component: (await import('@/pages/template/TemplatePage')).TemplatePage }) },
      { path: paths.archive, lazy: async () => ({ Component: (await import('@/pages/archive/ArchivePage')).ArchivePage }) },
      { path: '*', lazy: async () => ({ Component: (await import('@/pages/not-found/NotFoundPage')).NotFoundPage }) },
    ],
  },
]);
