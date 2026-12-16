import { Box, Card, CardContent, Typography } from '@neofloai/atoms';
import type { ReactNode } from 'react';

import { CLICKABLE_SX, TONE_SX } from './tones';
import type { Tone } from './tones';

interface KpiProps {
  label: string;
  value: ReactNode;
  /** The smaller figure after the value, e.g. "/ 54". */
  of?: string | undefined;
  detail?: ReactNode | undefined;
  tone?: Tone | undefined;
  /** Makes the whole card a button, e.g. to open the list behind the figure. */
  onClick?: (() => void) | undefined;
  /** Shows the card as the active filter. */
  selected?: boolean | undefined;
  children?: ReactNode | undefined;
}

/** A measured figure, what it measures and the fact that qualifies it. */
export function Kpi({ label, value, of, detail, tone, onClick, selected, children }: KpiProps) {
  const body = (
    <CardContent>
      <Typography variant="body2" sx={{ fontWeight: 500, ...(tone ? TONE_SX[tone] : { color: 'text.secondary' }) }}>
        {label}
      </Typography>
      <Typography variant="h3" component="p" sx={{ mt: 1, fontVariantNumeric: 'tabular-nums', ...(tone ? TONE_SX[tone] : {}) }}>
        {value}
        {of && (
          <Box component="span" sx={{ typography: 'body1', color: 'text.secondary', ml: 0.75 }}>
            {of}
          </Box>
        )}
      </Typography>
      {children}
      {detail && (
        <Typography variant="body2" sx={{ mt: 1, ...(tone ? TONE_SX[tone] : { color: 'text.secondary' }) }}>
          {detail}
        </Typography>
      )}
    </CardContent>
  );
  return (
    <Card component="section" sx={{ height: '100%', ...(selected ? { outline: '2px solid', outlineColor: 'primary.main' } : {}) }}>
      {onClick ? (
        <Box
          component="button"
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          sx={{ all: 'unset', boxSizing: 'border-box', display: 'block', width: '100%', height: '100%', ...CLICKABLE_SX }}
        >
          {body}
        </Box>
      ) : (
        body
      )}
    </Card>
  );
}
