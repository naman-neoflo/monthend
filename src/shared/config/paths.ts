/**
 * Every route the app has, as data.
 *
 * In shared rather than app because pages and features link to routes,
 * and neither may import from app. Link with these, never a string
 * literal, so renaming a route is one edit.
 */
export const paths = {
  dashboard: '/',
  myTasks: '/my-tasks',
  toReview: '/to-review',
  checklist: '/checklist',
  suggestions: '/checklist/suggestions',
  dataInbox: '/data-inbox',
  finalReview: '/final-review',
  balanceSheet: '/reports/balance-sheet',
  profitLoss: '/reports/profit-and-loss',
  runs: '/runs',
  auditLogs: '/audit-logs',
  settings: '/settings',
  review: '/review/:taskId',
  notifications: '/notifications',
  shared: '/shared',
} as const;

export type AppPath = (typeof paths)[keyof typeof paths];

/** A path with its `:param` segments filled in. */
export function pathTo(path: AppPath, params: Record<string, string>): string {
  return path.replaceAll(/:(\w+)/g, (_, key: string) => encodeURIComponent(params[key] ?? ''));
}
