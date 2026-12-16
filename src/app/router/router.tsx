import { createBrowserRouter } from 'react-router';

import { paths } from '@/shared/config/paths';

import { RouteErrorPage } from '../errors/RouteErrorPage';
import { AppLayout } from '../layout/AppLayout';

/** Every route, each page loaded on demand. There is no sign-in: the account menu switches profile. */
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: paths.dashboard, lazy: async () => ({ Component: (await import('@/pages/dashboard/DashboardPage')).DashboardPage }) },
      { path: paths.myTasks, lazy: async () => ({ Component: (await import('@/pages/my-tasks/MyTasksPage')).MyTasksPage }) },
      { path: paths.notifications, lazy: async () => ({ Component: (await import('@/pages/notifications/NotificationsPage')).NotificationsPage }) },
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
