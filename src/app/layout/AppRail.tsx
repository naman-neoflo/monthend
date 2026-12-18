import { Badge, Box, Drawer, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, NAVBAR_HEIGHT_PX, NeofloLogo, Stack, Tooltip, Typography } from '@neofloai/atoms';
import type { DrawerProps, SidebarResizeHandleProps, TooltipProps } from '@neofloai/atoms';
import type { ReactNode } from 'react';
import { Link, matchPath, useLocation } from 'react-router';

import type { NavGroup } from './navigation';

const RAIL_INSET_PX = 12;
const BRAND_INSET_PX = 20;
const LOGO_PX = 16;
const NAV_GLYPH_PX = 16;

interface AppRailProps {
  groups: readonly NavGroup[];
  /** Badges: open heads on My tasks, reviews waiting on To review. */
  counts: { tasks: number; reviews: number };
  /** "NOVEMBER 2026", over the groups. */
  periodText: string;
  dockProps?: DrawerProps;
  resizeHandleProps?: SidebarResizeHandleProps;
  resizeTooltipProps?: Omit<TooltipProps, 'children'>;
  peekProps?: DrawerProps;
  onNavigate?: () => void;
  footer?: ReactNode;
}

/**
 * The sidebar: the mark, the period, the grouped rows and the person card
 * at the foot. Rendered twice by the layout, docked and as the peek.
 */
export function AppRail({ groups, counts, periodText, dockProps, resizeHandleProps, resizeTooltipProps, peekProps, onNavigate, footer }: AppRailProps) {
  const { pathname } = useLocation();
  const contents = (
    <>
      {!peekProps && (
        <Box sx={{ height: NAVBAR_HEIGHT_PX.sm, flexShrink: 0, display: 'flex', alignItems: 'center', px: `${BRAND_INSET_PX}px`, color: 'text.primary' }}>
          <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
            <NeofloLogo variant="mark" size={LOGO_PX} />
            <Typography variant="body1" sx={{ fontWeight: 600 }}>
              Month-end close
            </Typography>
          </Stack>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: `${RAIL_INSET_PX}px` }}>
        <Typography variant="caption" color="text.secondary" sx={{ px: 1, letterSpacing: 1 }}>
          {periodText}
        </Typography>
        {groups.map((g) => (
          <List key={g.label} variant="nav" component="nav" aria-label={g.label} subheader={<ListSubheader>{g.label}</ListSubheader>}>
            {g.items.map(({ label, path, Icon, nested, count }) => {
              const selected = matchPath({ path, end: !nested }, pathname) !== null;
              return (
                <ListItemButton key={path} component={Link} to={path} selected={selected} aria-current={selected ? 'page' : undefined} onClick={onNavigate}>
                  <ListItemIcon>
                    <Icon size={NAV_GLYPH_PX} />
                  </ListItemIcon>
                  <ListItemText primary={label} />
                  {count && counts[count] > 0 && <Badge badgeContent={counts[count]} color="primary" sx={{ mr: 1.5 }} />}
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Box>
      {footer && <Box sx={{ p: `${RAIL_INSET_PX}px` }}>{footer}</Box>}
    </>
  );

  if (peekProps) {
    return (
      <Drawer size="sm" {...peekProps}>
        {contents}
      </Drawer>
    );
  }
  return (
    <Drawer variant="permanent" size="sm" {...dockProps}>
      {contents}
      {resizeHandleProps && (
        <Tooltip title="" {...resizeTooltipProps}>
          <Box {...resizeHandleProps} />
        </Tooltip>
      )}
    </Drawer>
  );
}
