import { AccountMenu, Avatar, Box, Divider, IconButton, ListItemIcon, ListItemText, ListSubheader, MenuItem, Navbar, Skeleton, Stack, Typography, useSidebarToggle, useSnackbar } from '@neofloai/atoms';
import { CalendarBlankIcon, CheckIcon, SidebarSimpleIcon } from '@neofloai/atoms/icons';
import { Suspense } from 'react';
import { Outlet, useNavigate } from 'react-router';

import { NotificationsMenu, PeriodCard, useClosure } from '@/features/closure';
import { paths } from '@/shared/config/paths';

import { AppRail } from './AppRail';

const MENU_GLYPH_PX = 16;

/** "Controller" rather than "Controller · Controller" when a title is the role. */
function roleLabel(title: string, role: string): string {
  return title === role ? title : `${title} · ${role}`;
}

/**
 * The shell every page renders inside: the rail full height on the left
 * with the period card at its foot, then the bar and the page. There is no
 * sign-in; the account menu lists every profile and switches between them.
 */
export function AppLayout() {
  const sidebar = useSidebarToggle();
  const navigate = useNavigate();
  const { success } = useSnackbar();
  const { user, state, switchUser } = useClosure();
  const profiles = state.users.filter((u) => u.active);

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
            {user && (
              <AccountMenu user={{ name: user.name, email: user.email, role: roleLabel(user.title, user.role) }}>
                <ListSubheader>Demo mode · switch profile</ListSubheader>
                {profiles.map((u) => (
                  <MenuItem
                    key={u.id}
                    selected={u.id === user.id}
                    onClick={() => {
                      if (u.id === user.id) return;
                      switchUser(u.id);
                      success(`Now acting as ${u.name} (${roleLabel(u.title, u.role)}).`);
                    }}
                  >
                    <ListItemIcon>
                      <Avatar size="sm" color={u.id === user.id ? 'error' : 'secondary'}>
                        {u.initials}
                      </Avatar>
                    </ListItemIcon>
                    <ListItemText primary={u.name} secondary={roleLabel(u.title, u.role)} />
                    {u.id === user.id && <CheckIcon size={MENU_GLYPH_PX} />}
                  </MenuItem>
                ))}
                <Divider />
                <MenuItem onClick={() => void navigate(paths.setup)}>
                  <CalendarBlankIcon size={MENU_GLYPH_PX} />
                  Close calendar & setup
                </MenuItem>
              </AccountMenu>
            )}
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
