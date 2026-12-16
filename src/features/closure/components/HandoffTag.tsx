import { Box, Tag, Tooltip } from '@neofloai/atoms';

import { HANDOFF_LABEL } from '../model/handoff';
import type { Handoff } from '../model/handoff';
import { HANDOFF_TAG } from './tones';

/** Hand-off state; a Waiting tag says how many inputs are open and names them on hover. */
export function HandoffTag({ handoff }: { handoff: Handoff }) {
  const n = handoff.open.length;
  const label = handoff.state === 'waiting' ? `Waiting · ${n}` : HANDOFF_LABEL[handoff.state];
  const tag = <Tag size="sm" variant={HANDOFF_TAG[handoff.state]} label={label} />;
  if (n === 0) return tag;
  return (
    <Tooltip title={`Waiting for ${handoff.open.join(', ')}`} describeChild>
      <Box component="span" tabIndex={0} sx={{ display: 'inline-flex' }}>
        {tag}
      </Box>
    </Tooltip>
  );
}
