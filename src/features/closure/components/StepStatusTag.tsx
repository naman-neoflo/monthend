import { Tag } from '@neofloai/atoms';

import { STEP_STATUS_LABEL } from '../model/status';
import type { StepStatus } from '../model/types';
import { STEP_TAG } from './tones';

export function StepStatusTag({ status, overdue }: { status: StepStatus; overdue?: boolean | undefined }) {
  if (overdue) return <Tag size="sm" appearance="outline" variant="orange" label={`${STEP_STATUS_LABEL[status]} · Overdue`} />;
  return <Tag size="sm" appearance="outline" variant={STEP_TAG[status]} label={STEP_STATUS_LABEL[status]} />;
}
