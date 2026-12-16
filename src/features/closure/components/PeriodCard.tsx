import { Box, Menu, MenuItem, Tag, Typography } from '@neofloai/atoms';
import { surface } from '@neofloai/atoms/tokens';
import { useState } from 'react';

import { modeColor } from '@/shared/lib/modeColor';
import { dayLabel, formatMonthYear } from '@/shared/lib/workday';

import { useClosure } from '../state/useClosure';

/** The rail's footer: the period, Open or Locked, and today's close day. Opens a switcher when there is more than one. */
export function PeriodCard() {
  const { state, period, closeDay, switchPeriod } = useClosure();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const many = state.periods.length > 1;
  return (
    <Box sx={{ p: 1.5, flexShrink: 0 }}>
      <Box
        component="button"
        type="button"
        disabled={!many}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-label={many ? 'Switch period' : undefined}
        sx={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'block', p: 1.5, borderRadius: 1, bgcolor: modeColor(surface.layers.card3), cursor: many ? 'pointer' : 'default', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
          Period
        </Typography>
        <Typography variant="body1" sx={{ fontWeight: 600 }}>
          {formatMonthYear(period.monthEnd)}
        </Typography>
        <Tag
          size="sm"
          variant={period.status === 'locked' ? 'secondary' : 'information'}
          label={period.status === 'locked' ? 'Locked' : `Open · Day ${dayLabel(closeDay)}`}
        />
      </Box>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {state.periods.toReversed().map((p) => (
          <MenuItem
            key={p.id}
            selected={p.id === period.id}
            onClick={() => {
              switchPeriod(p.id);
              setAnchor(null);
            }}
          >
            {`${formatMonthYear(p.monthEnd)} · ${p.status === 'locked' ? 'Locked' : 'Open'}`}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}
