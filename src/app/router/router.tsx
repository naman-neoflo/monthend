import { createBrowserRouter } from 'react-router';

import { paths } from '@/shared/config/paths';

import { RouteErrorPage } from '../errors/RouteErrorPage';
import { AppLayout } from '../layout/AppLayout';

/** Every route, each page loaded on demand. There is no sign-in: the person card switches profile. */
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: paths.dashboard, lazy: async () => ({ Component: (await import('@/pages/dashboard/DashboardPage')).DashboardPage }) },
      { path: paths.myTasks, lazy: async () => ({ Component: (await import('@/pages/my-tasks/MyTasksPage')).MyTasksPage }) },
      { path: paths.toReview, lazy: async () => ({ Component: (await import('@/pages/to-review/ToReviewPage')).ToReviewPage }) },
      { path: paths.checklist, lazy: async () => ({ Component: (await import('@/pages/checklist/ChecklistPage')).ChecklistPage }) },
      { path: paths.suggestions, lazy: async () => ({ Component: (await import('@/pages/suggestions/SuggestionsPage')).SuggestionsPage }) },
      { path: paths.dataInbox, lazy: async () => ({ Component: (await import('@/pages/data-inbox/DataInboxPage')).DataInboxPage }) },
      { path: paths.finalReview, lazy: async () => ({ Component: (await import('@/pages/final-review/FinalReviewPage')).FinalReviewPage }) },
      { path: paths.balanceSheet, lazy: async () => ({ Component: (await import('@/pages/balance-sheet/BalanceSheetPage')).BalanceSheetPage }) },
      { path: paths.profitLoss, lazy: async () => ({ Component: (await import('@/pages/profit-loss/ProfitLossPage')).ProfitLossPage }) },
      { path: paths.runs, lazy: async () => ({ Component: (await import('@/pages/runs/RunsPage')).RunsPage }) },
      { path: paths.auditLogs, lazy: async () => ({ Component: (await import('@/pages/audit-logs/AuditLogsPage')).AuditLogsPage }) },
      { path: paths.settings, lazy: async () => ({ Component: (await import('@/pages/settings/SettingsPage')).SettingsPage }) },
      { path: paths.review, lazy: async () => ({ Component: (await import('@/pages/review/ReviewPage')).ReviewPage }) },
      { path: paths.notifications, lazy: async () => ({ Component: (await import('@/pages/notifications/NotificationsPage')).NotificationsPage }) },
      { path: paths.shared, lazy: async () => ({ Component: (await import('@/pages/shared/SharedPage')).SharedPage }) },
      { path: '*', lazy: async () => ({ Component: (await import('@/pages/not-found/NotFoundPage')).NotFoundPage }) },
    ],
  },
]);
