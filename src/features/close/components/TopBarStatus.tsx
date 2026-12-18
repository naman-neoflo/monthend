import { Badge, Button, IconButton, ListItemText, Menu, MenuItem, Stack, Tag, Tooltip, Typography } from '@neofloai/atoms';
import { BellIcon, CaretDownIcon, ClockIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

import { bdLabel, dateOf, dayShort, stamp, timeOf } from '../model/calendar';
import { bdNow, periodLabel, scopeLabel, unreadCount } from '../model/close';
import { markRead, setCurrentPeriod } from '../model/actions';
import { useClose } from '../state/useClose';
import { ClockDialog } from './ClockDialog';

/**
 * The right of the top bar and the chips after the screen name: which
 * close, its scope, the business day and time on the demo clock, and the
 * bell with this person's notices.
 */
export function TopBarStatus({ title }: { title: string }) {
  const { state, user, period, update } = useClose();
  const navigate = useNavigate();
  const [monthAnchor, setMonthAnchor] = useState<HTMLElement | null>(null);
  const [bellAnchor, setBellAnchor] = useState<HTMLElement | null>(null);
  const [clockOpen, setClockOpen] = useState(false);
  const bd = bdNow(state, period);
  const unread = unreadCount(state, user.id);
  const mine = state.notices.filter((n) => n.userId === user.id).slice(0, 8);

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
      <Typography variant="h6" component="h1" noWrap sx={{ display: { xs: 'none', sm: 'block' } }}>
        {title}
      </Typography>
      {user.role !== 'External' && (
        <Button size="sm" variant="secondary" appearance="outline" endIcon={<CaretDownIcon />} onClick={(e) => setMonthAnchor(e.currentTarget)} sx={{ whiteSpace: 'nowrap' }}>
          {`${periodLabel(period)} close`}
        </Button>
      )}
      <Menu anchorEl={monthAnchor} open={monthAnchor !== null} onClose={() => setMonthAnchor(null)}>
        {state.periods.map((p) => (
          <MenuItem
            key={p.id}
            selected={p.id === period.id}
            onClick={() => {
              update((s) => setCurrentPeriod(s, p.id));
              setMonthAnchor(null);
            }}
          >
            <ListItemText primary={`${periodLabel(p)} close`} secondary={p.status} />
          </MenuItem>
        ))}
      </Menu>
      {user.role !== 'External' && <Tag variant="secondary" label={scopeLabel(state, period)} sx={{ display: { xs: 'none', lg: 'inline-flex' } }} />}
      <Stack sx={{ flex: 1 }} />
      <Tooltip title="Demo clock: move time forward to see reminders, escalations and the BD+4 refresh">
        <Button size="sm" variant="secondary" appearance="text" startIcon={<ClockIcon />} onClick={() => setClockOpen(true)} sx={{ whiteSpace: 'nowrap', display: { xs: 'none', md: 'inline-flex' } }}>
          {`${bd >= -3 && bd <= 6 ? bdLabel(bd) : 'Outside close'} · ${dayShort(dateOf(state.now))} · ${timeOf(state.now)}`}
        </Button>
      </Tooltip>
      <IconButton variant="secondary" appearance="outline" size="sm" aria-label={`Notifications, ${unread} unread`} onClick={(e) => setBellAnchor(e.currentTarget)}>
        <Badge badgeContent={unread} color="error" max={99}>
          <BellIcon />
        </Badge>
      </IconButton>
      <Menu anchorEl={bellAnchor} open={bellAnchor !== null} onClose={() => setBellAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { width: 400, maxWidth: '90vw' } } }}>
        {mine.length === 0 && (
          <MenuItem disabled>
            <ListItemText primary="No notifications" />
          </MenuItem>
        )}
        {mine.map((n) => (
          <MenuItem
            key={n.id}
            onClick={() => {
              update((s) => markRead(s, user.id, n.id));
              setBellAnchor(null);
              void navigate(n.link);
            }}
            sx={{ whiteSpace: 'normal', alignItems: 'flex-start' }}
          >
            <ListItemText
              primary={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  {!n.read && <Tag size="sm" variant="primary" label="New" />}
                  <Typography variant="body2" sx={{ fontWeight: n.read ? 400 : 600 }}>
                    {n.title}
                  </Typography>
                </Stack>
              }
              secondary={`${n.event} · ${stamp(n.at)}`}
            />
          </MenuItem>
        ))}
        <MenuItem
          onClick={() => {
            update((s) => markRead(s, user.id));
          }}
        >
          <ListItemText primary="Mark all as read" />
        </MenuItem>
        <MenuItem
          onClick={() => {
            setBellAnchor(null);
            void navigate(paths.notifications);
          }}
        >
          <ListItemText primary="All notifications and emails" />
        </MenuItem>
      </Menu>
      <ClockDialog open={clockOpen} onClose={() => setClockOpen(false)} />
    </Stack>
  );
}
