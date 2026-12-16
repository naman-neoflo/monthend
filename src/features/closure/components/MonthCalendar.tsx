import { Box, Typography } from '@neofloai/atoms';
import { surface, text } from '@neofloai/atoms/tokens';

import { modeColor } from '@/shared/lib/modeColor';
import { dayLabel, dayOfWeek, formatMonthYear, isWeekend, monthDays } from '@/shared/lib/workday';

export type DayKind = 'pre' | 'me' | 'close' | 'today' | 'holiday';

const KIND: Record<DayKind, { bg: Parameters<typeof modeColor>[0]; fg: Parameters<typeof modeColor>[0] }> = {
  pre: { bg: surface.success.subtleHover, fg: text.success[3] },
  me: { bg: surface.layers.card4OnColor, fg: text.default['heading on-color'] },
  close: { bg: surface.information.default, fg: text.information[3] },
  today: { bg: surface.primary.default, fg: text.default['heading on-color'] },
  holiday: { bg: surface.error.default, fg: text.error[3] },
};

const HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface MonthCalendarProps {
  /** Any date in the month to draw. */
  month: string;
  marks: ReadonlyMap<string, { kind: DayKind; day?: number | undefined }>;
}

/** One month, Monday first, with pre-close, month-end, close days, today and holidays marked. */
export function MonthCalendar({ month, marks }: MonthCalendarProps) {
  const days = monthDays(month);
  const first = days[0] ?? month;
  const lead = (dayOfWeek(first) + 6) % 7;
  return (
    <Box>
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
        {formatMonthYear(month)}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5, textAlign: 'center' }}>
        {HEAD.map((h) => (
          <Typography key={h} variant="caption" color="text.secondary" sx={{ py: 0.5 }}>
            {h}
          </Typography>
        ))}
        {Array.from({ length: lead }, (_, i) => `lead-${i}`).map((k) => (
          <Box key={k} />
        ))}
        {days.map((d) => {
          const mark = marks.get(d);
          const c = mark ? KIND[mark.kind] : null;
          return (
            <Box
              key={d}
              sx={{
                borderRadius: 1,
                minHeight: 44,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: c ? modeColor(c.bg) : undefined,
                color: c ? modeColor(c.fg) : isWeekend(d) ? 'text.disabled' : 'text.primary',
              }}
            >
              <Typography variant="body2" sx={{ color: 'inherit' }}>
                {Number(d.slice(8))}
              </Typography>
              {mark && (
                <Typography variant="caption" sx={{ color: 'inherit', fontWeight: 600, lineHeight: 1 }}>
                  {mark.kind === 'holiday' ? 'Hol.' : dayLabel(mark.day ?? 0)}
                </Typography>
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
