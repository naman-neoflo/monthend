import { Card, CardContent, Typography } from '@neofloai/atoms';
import { text } from '@neofloai/atoms/tokens';
import type { ReactNode } from 'react';

import { modeColor } from '@/shared/lib/modeColor';

import { clickable, clickSx } from './display';

const TONE = {
  default: undefined,
  success: text.success[3],
  error: text.error[3],
  warning: text.orange[3],
  info: text.information[3],
} as const;

export type Tone = keyof typeof TONE;

/** One figure with its label, as the tiles across the top of a screen. */
export function StatTile({ value, label, hint, tone = 'default', onClick }: { value: ReactNode; label: string; hint?: ReactNode; tone?: Tone; onClick?: () => void }) {
  const ink = TONE[tone];
  return (
    <Card component="section" {...clickable(onClick, label)} sx={{ height: '100%', ...clickSx(onClick) }}>
      <CardContent>
        {hint !== undefined && (
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
        )}
        <Typography variant="h4" sx={ink ? { color: modeColor(ink) } : undefined}>
          {value}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {hint ?? label}
        </Typography>
      </CardContent>
    </Card>
  );
}
