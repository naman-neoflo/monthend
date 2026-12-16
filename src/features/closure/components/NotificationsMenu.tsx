import { Badge, Box, IconButton, Menu, MenuItem, Typography } from '@neofloai/atoms';
import { BellIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { pathTo, paths } from '@/shared/config/paths';

import { useClosure } from '../state/useClosure';

function target(link: string): string {
  if (link.startsWith('task:')) return pathTo(paths.task, { ref: link.slice(5) });
  if (link.startsWith('rec:')) return `${paths.reconciliations}?account=${link.slice(4)}`;
  return paths.dashboard;
}

/**
 * In-app notifications: the daily digest, submissions for review and
 * @mentions. In production these also go out by email, Teams or Slack.
 */
export function NotificationsMenu() {
  const navigate = useNavigate();
  const { state, user, markRead } = useClosure();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const mine = state.notifications.filter((n) => n.userId === user?.id).toReversed();
  const unread = mine.filter((n) => !n.read).length;
  return (
    <>
      <IconButton variant="secondary" appearance="text" size="sm" aria-label={`Notifications, ${unread} unread`} onClick={(e) => setAnchor(e.currentTarget)}>
        <Badge badgeContent={unread} color="error">
          <BellIcon />
        </Badge>
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => {
          setAnchor(null);
          markRead();
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {mine.length === 0 && <MenuItem disabled>No notifications</MenuItem>}
        {mine.slice(0, 12).map((n) => (
          <MenuItem
            key={n.id}
            onClick={() => {
              setAnchor(null);
              markRead();
              void navigate(target(n.link));
            }}
          >
            <Box sx={{ maxWidth: 340, whiteSpace: 'normal' }}>
              <Typography variant="body2" sx={{ fontWeight: n.read ? 400 : 600 }}>
                {n.text}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {n.at.replace('T', ' ').slice(0, 16)}
              </Typography>
            </Box>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
