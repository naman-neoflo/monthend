import { Box, Menu, MenuItem, Tag, Typography } from '@neofloai/atoms';
import { surface } from '@neofloai/atoms/tokens';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

import { modeColor } from '@/shared/lib/modeColor';
import { dayLabel, formatMonthYear } from '@/shared/lib/workday';

import { useClosure } from '../state/useClosure';

function label(status: string): string {
  return status === 'locked' ? 'Locked' : status === 'draft' ? 'Draft' : 'Published';
}

/** The rail's footer: the period, Open or Locked, and today's close day. Opens a switcher when there is more than one, else the archive. */
export function PeriodCard() {
  const { state, period, closeDay, switchPeriod, user } = useClosure();
  const periods = state.periods.filter((p) => p.status !== 'draft' || user?.role === 'Controller');
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  const many = periods.length > 1;
  return (
    <Box sx={{ p: 1.5, flexShrink: 0 }}>
      <Box
        component="button"
        type="button"
        onClick={(e) => (many ? setAnchor(e.currentTarget) : void navigate(paths.archive))}
        aria-label={many ? 'Switch period' : 'Open archive and audit trail'}
        sx={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'block', p: 1.5, borderRadius: 1, bgcolor: modeColor(surface.layers.card3), cursor: 'pointer', '&:hover': { bgcolor: modeColor(surface.layers.card2) }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
          Period
        </Typography>
        <Typography variant="body1" sx={{ fontWeight: 600 }}>
          {formatMonthYear(period.monthEnd)}
        </Typography>
        <Tag
          size="sm"
          variant={period.status === 'locked' ? 'secondary' : period.status === 'draft' ? 'warning' : 'information'}
          label={period.status === 'published' ? `Published · Day ${dayLabel(closeDay)}` : label(period.status)}
        />
      </Box>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {periods.toReversed().map((p) => (
          <MenuItem
            key={p.id}
            selected={p.id === period.id}
            onClick={() => {
              switchPeriod(p.id);
              setAnchor(null);
            }}
          >
            {`${formatMonthYear(p.monthEnd)} · ${label(p.status)}`}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}
