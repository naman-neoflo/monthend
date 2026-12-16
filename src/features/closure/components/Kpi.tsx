import { Box, Card, CardContent, Typography } from '@neofloai/atoms';
import type { ReactNode } from 'react';

import { TONE_SX } from './tones';
import type { Tone } from './tones';

interface KpiProps {
  label: string;
  value: ReactNode;
  /** The smaller figure after the value, e.g. "/ 54". */
  of?: string | undefined;
  detail?: ReactNode | undefined;
  tone?: Tone | undefined;
  children?: ReactNode | undefined;
}

/** A measured figure, what it measures and the fact that qualifies it. */
export function Kpi({ label, value, of, detail, tone, children }: KpiProps) {
  return (
    <Card component="section" sx={{ height: '100%' }}>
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
    </Card>
  );
}
