import { Alert, Box, Stack, Typography } from '@neofloai/atoms';
import type { ReactNode } from 'react';

import { formatLong, formatMonthYear } from '@/shared/lib/workday';

import { shortName } from '../model/people';
import { useClosure } from '../state/useClosure';

interface ScreenProps {
  eyebrow?: ReactNode | undefined;
  title: string;
  actions?: ReactNode | undefined;
  children: ReactNode;
}

/** A page: eyebrow, title and actions, then a scrolling body. Says when the period is read-only. */
export function Screen({ eyebrow, title, actions, children }: ScreenProps) {
  const { period, state, user } = useClosure();
  const locked = period.status === 'locked';
  return (
    <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', '@media print': { overflow: 'visible' } }}>
      <Stack sx={{ p: 3, gap: 3, maxWidth: 1440, mx: 'auto' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 2, alignItems: { md: 'flex-end' } }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {eyebrow && (
              <Typography variant="body2" color="text.secondary">
                {eyebrow}
              </Typography>
            )}
            <Typography variant="h3" component="h1">
              {title}
            </Typography>
          </Box>
          {actions && (
            <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap', '@media print': { display: 'none' } }}>
              {actions}
            </Stack>
          )}
        </Stack>
        {locked && (
          <Alert severity="info" title={`${formatMonthYear(period.monthEnd)} is locked`}>
            {`Read-only for everyone. Locked by ${shortName(state.users, period.lockedBy)}${period.lockedAt ? ` on ${formatLong(period.lockedAt.slice(0, 10))}` : ''}. ${user?.role === 'Controller' ? 'You can unlock it from Archive & audit trail, with a reason.' : 'Only the Controller can unlock it.'}`}
          </Alert>
        )}
        {user?.role === 'Viewer' && !locked && (
          <Alert severity="info" title="Read-only access">
            Auditors and viewers can read every period, the evidence and the audit log.
          </Alert>
        )}
        {children}
      </Stack>
    </Box>
  );
}
