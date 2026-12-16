import { Badge, Box, Divider, IconButton, Menu, MenuItem, Typography } from '@neofloai/atoms';
import { BellIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

import { NOTICE_LABEL } from '../model/notices';
import { useClosure } from '../state/useClosure';
import { noticeTarget } from './noticeLink';

const SHOWN = 8;

/** The bell: the latest notices with an unread count, and the way to the full list. */
export function NotificationsMenu() {
  const navigate = useNavigate();
  const { state, user, markRead } = useClosure();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const mine = state.notifications.filter((n) => n.userId === user?.id).toReversed();
  const unread = mine.filter((n) => !n.read).length;
  const go = (to: string) => {
    setAnchor(null);
    void navigate(to);
  };
  return (
    <>
      <IconButton variant="secondary" appearance="text" size="sm" aria-label={`Notifications, ${unread} unread`} onClick={(e) => setAnchor(e.currentTarget)}>
        <Badge badgeContent={unread} color="error">
          <BellIcon />
        </Badge>
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {mine.length === 0 && <MenuItem disabled>No notifications</MenuItem>}
        {mine.slice(0, SHOWN).map((n) => (
          <MenuItem
            key={n.id}
            onClick={() => {
              markRead([n.id]);
              go(noticeTarget(n.link));
            }}
          >
            <Box sx={{ maxWidth: 360, whiteSpace: 'normal' }}>
              <Typography variant="body2" sx={{ fontWeight: n.read ? 400 : 600 }}>
                {n.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {n.text}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {`${NOTICE_LABEL[n.code]} · ${n.at.replace('T', ' ').slice(0, 16)}${n.emailed ? ' · emailed' : ''}`}
              </Typography>
            </Box>
          </MenuItem>
        ))}
        <Divider />
        {unread > 0 && <MenuItem onClick={() => markRead()}>Mark all as read</MenuItem>}
        <MenuItem onClick={() => go(paths.notifications)}>{`See all notifications (${mine.length})`}</MenuItem>
      </Menu>
    </>
  );
}
