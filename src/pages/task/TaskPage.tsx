import { useParams } from 'react-router';

import { TaskDetailScreen } from '@/features/closure';

export function TaskPage() {
  const { ref = '' } = useParams();
  return <TaskDetailScreen taskRef={ref} />;
}
