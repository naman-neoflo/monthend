import { Alert, Box, Button, IconButton, Navbar, Skeleton, Stack, useSidebarToggle } from '@neofloai/atoms';
import { SidebarSimpleIcon } from '@neofloai/atoms/icons';
import { Suspense } from 'react';
import { matchPath, Navigate, Outlet, useLocation, useNavigate } from 'react-router';

import { TopBarStatus, UserCard, useShell } from '@/features/close';
import { paths } from '@/shared/config/paths';

import { AppRail } from './AppRail';
import { EXTERNAL_GROUPS, groupsFor, NAV_GROUPS } from './navigation';

const TITLES: { path: string; title: string }[] = [
  { path: paths.dashboard, title: 'Dashboard' },
  { path: paths.myTasks, title: 'My tasks' },
  { path: paths.toReview, title: 'To review' },
  { path: paths.suggestions, title: 'Suggested points' },
  { path: paths.checklist, title: 'Checklist' },
  { path: paths.dataInbox, title: 'Data inbox' },
  { path: paths.finalReview, title: 'Final review & lock' },
  { path: paths.balanceSheet, title: 'Balance sheet' },
  { path: paths.profitLoss, title: 'Profit and loss' },
  { path: paths.runs, title: 'Runs' },
  { path: paths.auditLogs, title: 'Audit logs' },
  { path: paths.settings, title: 'Settings' },
  { path: paths.review, title: 'Review' },
  { path: paths.notifications, title: 'Notifications' },
  { path: paths.shared, title: 'Sharing' },
];

/**
 * The shell: the rail full height on the left with the person card (the
 * demo's profile switcher) at its foot, then the bar with the close's
 * month, scope, clock and bell, and the page.
 */
export function AppLayout() {
  // On a phone the rail starts hidden so a review fills the screen (AT-34).
  const sidebar = useSidebarToggle({ defaultHidden: window.matchMedia('(max-width: 767px)').matches });
  const { pathname } = useLocation();
  const shell = useShell();
  const navigate = useNavigate();
  const groups = groupsFor(shell.external ? EXTERNAL_GROUPS : NAV_GROUPS, shell.canSee);
  const title = TITLES.find((t) => matchPath({ path: t.path, end: true }, pathname))?.title ?? '';
  const known = TITLES.some((t) => matchPath({ path: t.path, end: true }, pathname) !== null);
  const allowed = !known || shell.canSee(pathname);
  if (!allowed && (pathname === paths.dashboard || shell.external)) return <Navigate to={shell.home} replace />;

  return (
    <Stack direction="row" sx={{ height: '100vh', '@media print': { height: 'auto' } }}>
      <Box sx={{ display: 'flex', '@media print': { display: 'none' } }}>
        <AppRail groups={groups} counts={shell.counts} periodText={shell.periodText} dockProps={sidebar.dockProps} resizeHandleProps={sidebar.resizeHandleProps} resizeTooltipProps={sidebar.resizeTooltipProps} footer={<UserCard />} />
      </Box>
      <Stack component="main" sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ '@media print': { display: 'none' } }}>
          <Navbar>
            <IconButton variant="secondary" appearance="text" size="sm" {...sidebar.toggleProps}>
              <SidebarSimpleIcon />
            </IconButton>
            <TopBarStatus title={title} />
          </Navbar>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          <Suspense fallback={<Skeleton variant="rectangular" sx={{ height: 320, m: 3 }} />}>
            {allowed ? (
              <Outlet />
            ) : (
              <Box sx={{ p: { xs: 2, md: 4 }, maxWidth: 640 }}>
                <Alert
                  severity="warning"
                  action={
                    <Button size="sm" variant="secondary" appearance="outline" onClick={() => void navigate(shell.home)}>
                      Go to my start page
                    </Button>
                  }
                >
                  You don&apos;t have access to this page. Your role sees only the screens in the menu.
                </Alert>
              </Box>
            )}
          </Suspense>
        </Box>
      </Stack>
      <AppRail groups={groups} counts={shell.counts} periodText={shell.periodText} peekProps={sidebar.peekProps} onNavigate={sidebar.closePeek} footer={<UserCard />} />
    </Stack>
  );
}
