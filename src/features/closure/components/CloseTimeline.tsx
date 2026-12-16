import { Box, Stack, Typography } from '@neofloai/atoms';
import { surface, text } from '@neofloai/atoms/tokens';

import { modeColor } from '@/shared/lib/modeColor';
import { dayLabel, formatShort } from '@/shared/lib/workday';

import { CLOSE_DAYS, dueDate } from '../model/calendar';
import type { TaskView } from '../model/status';
import type { Holiday } from '../model/types';

type DayTone = 'done' | 'late' | 'today' | 'me' | 'ahead';

const TONE: Record<DayTone, { bg: Parameters<typeof modeColor>[0]; fg: Parameters<typeof modeColor>[0] }> = {
  done: { bg: surface.success.subtleHover, fg: text.success[3] },
  late: { bg: surface.orange.default, fg: text.orange[3] },
  today: { bg: surface.primary.default, fg: text.default['heading on-color'] },
  me: { bg: surface.layers.card4OnColor, fg: text.default['heading on-color'] },
  ahead: { bg: surface.layers.card2, fg: text.default.b2 },
};

interface CloseTimelineProps {
  monthEnd: string;
  holidays: readonly Holiday[];
  asOf: string;
  views: readonly TaskView[];
  /** Opens the tasks due on that date. */
  onDay: (date: string) => void;
}

/**
 * D-5 to D+6 with month-end between. A day is green once everything due
 * on it is done, orange while something due on it is overdue, blue today.
 */
export function CloseTimeline({ monthEnd, holidays, asOf, views, onDay }: CloseTimelineProps) {
  const days = [...CLOSE_DAYS.filter((d) => d < 0), 0, ...CLOSE_DAYS.filter((d) => d > 0)];
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Stack direction="row" sx={{ gap: 1, minWidth: 880 }}>
        {days.map((d) => {
          const date = d === 0 ? monthEnd : dueDate(monthEnd, d, holidays);
          const due = views.filter((v) => v.task.closeDay === d);
          let tone: DayTone = 'ahead';
          if (d === 0) tone = 'me';
          if (date === asOf) tone = 'today';
          else if (d !== 0 && date < asOf) tone = due.some((v) => v.status !== 'complete') ? 'late' : 'done';
          const c = TONE[tone];
          return (
            <Box
              key={d}
              component="button"
              type="button"
              onClick={() => onDay(date)}
              title={`${due.length} task${due.length === 1 ? '' : 's'} due · open them`}
              sx={{
                all: 'unset',
                flex: 1,
                borderRadius: 1,
                py: 1,
                textAlign: 'center',
                cursor: 'pointer',
                bgcolor: modeColor(c.bg),
                color: modeColor(c.fg),
                '&:hover': { filter: 'brightness(0.95)' },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'inherit' }}>
                {`${dayLabel(d)}${tone === 'today' ? ' · Today' : ''}`}
              </Typography>
              <Typography variant="body2" sx={{ color: 'inherit' }}>
                {formatShort(date)}
              </Typography>
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}
