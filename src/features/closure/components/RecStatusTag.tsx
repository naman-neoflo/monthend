import { Tag } from '@neofloai/atoms';

import { REC_STATUS_LABEL } from '../model/status';
import type { RecStatus } from '../model/status';
import { REC_TAG } from './tones';

export function RecStatusTag({ status }: { status: RecStatus }) {
  return <Tag size="sm" appearance="outline" variant={REC_TAG[status]} label={REC_STATUS_LABEL[status]} />;
}
