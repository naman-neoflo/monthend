import { Box, tableAmountType } from '@neofloai/atoms';

import { formatAmount } from '../model/money';
import { TONE_SX } from './tones';
import type { Tone } from './tones';

/** An amount in tabular figures, credits in brackets; a dash when there is none. */
export function Amount({ value, tone }: { value: number | null | undefined; tone?: Tone | undefined }) {
  if (value === null || value === undefined) {
    return (
      <Box component="span" sx={{ color: 'text.secondary' }}>
        —
      </Box>
    );
  }
  return (
    <Box component="span" sx={{ ...tableAmountType, ...(tone ? TONE_SX[tone] : {}) }}>
      {formatAmount(value)}
    </Box>
  );
}
