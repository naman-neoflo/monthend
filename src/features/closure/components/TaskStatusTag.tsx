import { Tag } from '@neofloai/atoms';

import { TASK_STATUS_LABEL } from '../model/status';
import type { TaskStatus } from '../model/status';
import { TASK_TAG } from './tones';

/** Task status; an overdue task says so in words, not only colour. */
export function TaskStatusTag({ status, overdue }: { status: TaskStatus; overdue?: boolean | undefined }) {
  if (overdue) return <Tag size="sm" appearance="outline" variant="orange" label="Overdue" />;
  return <Tag size="sm" appearance="outline" variant={TASK_TAG[status]} label={TASK_STATUS_LABEL[status]} />;
}
