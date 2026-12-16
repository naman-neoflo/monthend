import { AccountMenu, Box, IconButton, MenuItem, Navbar, Skeleton, Stack, Typography, useSidebarToggle } from '@neofloai/atoms';
import { CalendarBlankIcon, SidebarSimpleIcon, UserSwitchIcon } from '@neofloai/atoms/icons';
import { Suspense } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router';

import { NotificationsMenu, PeriodCard, useClosure } from '@/features/closure';
import { paths } from '@/shared/config/paths';

import { AppRail } from './AppRail';

const MENU_GLYPH_PX = 16;

/**
 * The shell every signed-in page renders inside: the rail full height on
 * the left with the period card at its foot, then the bar and the page.
 */
export function AppLayout() {
  const sidebar = useSidebarToggle();
  const navigate = useNavigate();
  const { user, state, signOut } = useClosure();

  if (!user) return <Navigate to={paths.signIn} replace />;

  return (
    <Stack direction="row" sx={{ height: '100vh', '@media print': { height: 'auto' } }}>
      <Box sx={{ display: 'flex', '@media print': { display: 'none' } }}>
        <AppRail
          dockProps={sidebar.dockProps}
          resizeHandleProps={sidebar.resizeHandleProps}
          resizeTooltipProps={sidebar.resizeTooltipProps}
          footer={<PeriodCard />}
        />
      </Box>

      <Stack component="main" sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ '@media print': { display: 'none' } }}>
          <Navbar>
            <IconButton variant="secondary" appearance="text" size="sm" {...sidebar.toggleProps}>
              <SidebarSimpleIcon />
            </IconButton>
            <Typography variant="body2" color="text.secondary">
              {state.company.name}
            </Typography>
            <Box sx={{ flex: 1 }} />
            <NotificationsMenu />
            <AccountMenu
              user={{ name: user.name, email: user.email, role: `${user.title} · ${user.role}` }}
              onSignOut={() => {
                signOut();
                void navigate(paths.signIn);
              }}
            >
              <MenuItem onClick={() => void navigate(paths.signIn)}>
                <UserSwitchIcon size={MENU_GLYPH_PX} />
                Switch user
              </MenuItem>
              <MenuItem onClick={() => void navigate(paths.setup)}>
                <CalendarBlankIcon size={MENU_GLYPH_PX} />
                Close calendar & setup
              </MenuItem>
            </AccountMenu>
          </Navbar>
        </Box>
        <Suspense fallback={<Skeleton variant="rectangular" sx={{ flex: 1, m: 3 }} />}>
          <Outlet />
        </Suspense>
      </Stack>

      <AppRail peekProps={sidebar.peekProps} onNavigate={sidebar.closePeek} footer={<PeriodCard />} />
    </Stack>
  );
}
