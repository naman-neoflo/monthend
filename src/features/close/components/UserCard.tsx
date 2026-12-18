import { Avatar, Box, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, Stack, Typography, useSnackbar } from '@neofloai/atoms';
import { CaretUpDownIcon } from '@neofloai/atoms/icons';
import { surface } from '@neofloai/atoms/tokens';
import { useState } from 'react';
import type { MouseEvent } from 'react';
import { useNavigate } from 'react-router';

import { modeColor } from '@/shared/lib/modeColor';

import { homeFor } from '../model/access';
import { dateOf } from '../model/calendar';
import { useClose } from '../state/useClose';

const GROUPS: { label: string; roles: string[] }[] = [
  { label: 'Leadership', roles: ['Controller', 'CFO'] },
  { label: 'Managers and checkers', roles: ['Senior accountant'] },
  { label: 'Makers', roles: ['Staff accountant', 'FP&A'] },
  { label: 'Audit, IT and external', roles: ['Internal audit', 'ERP / IT', 'External'] },
];

/**
 * The person card at the foot of the rail. Sign-in (SSO with MFA) cannot
 * run in a prototype, so this is the demo's profile switcher: pick anyone
 * and every screen shows what that person would see and may do.
 */
export function UserCard() {
  const { state, user, switchUser } = useClose();
  const { success } = useSnackbar();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Box component="button" type="button" onClick={(e: MouseEvent<HTMLElement>) => setAnchor(e.currentTarget)} aria-label="Switch profile" sx={{ all: 'unset', boxSizing: 'border-box', display: 'block', width: '100%', cursor: 'pointer', borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', p: 1.5, width: '100%', borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: modeColor(surface.layers.card1) }}>
          <Avatar size="md">{user.initials}</Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body1" noWrap sx={{ fontWeight: 600 }}>
              {user.name}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {user.title}
            </Typography>
          </Box>
          <CaretUpDownIcon />
        </Stack>
      </Box>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'top', horizontal: 'left' }} transformOrigin={{ vertical: 'bottom', horizontal: 'left' }} slotProps={{ paper: { sx: { maxHeight: '80vh', width: 320 } } }}>
        <ListSubheader>Demo mode · switch profile</ListSubheader>
        {GROUPS.flatMap((g) =>
          [<ListSubheader key={g.label}>{g.label}</ListSubheader>].concat(
          state.users
            .filter((u) => g.roles.includes(u.role) && u.active && !u.pending && (!u.endDate || u.endDate >= dateOf(state.now)))
            .map((u) => (
              <MenuItem
                key={u.id}
                selected={u.id === user.id}
                onClick={() => {
                  setAnchor(null);
                  if (u.id === user.id) return;
                  switchUser(u.id);
                  success(`Now acting as ${u.name}, ${u.title}.`);
                  void navigate(homeFor(u));
                }}
              >
                <ListItemIcon>
                  <Avatar size="sm">{u.initials}</Avatar>
                </ListItemIcon>
                <ListItemText primary={u.name} secondary={`${u.title} · ${u.checklistRole}`} />
              </MenuItem>
            )),
          ),
        )}
      </Menu>
    </>
  );
}
