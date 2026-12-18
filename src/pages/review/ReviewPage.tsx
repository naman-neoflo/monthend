import { useParams } from 'react-router';

import { PhoneReviewScreen } from '@/features/close';

export function ReviewPage() {
  const { taskId = '' } = useParams();
  return <PhoneReviewScreen key={taskId} taskId={taskId} />;
}
