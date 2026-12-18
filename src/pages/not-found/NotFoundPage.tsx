import { Alert, Box, Button } from '@neofloai/atoms';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <Box sx={{ p: 4 }}>
      <Alert severity="info" title="Page not found" action={<Button size="sm" onClick={() => void navigate(paths.dashboard)}>Go to dashboard</Button>}>
        This address does not match any screen.
      </Alert>
    </Box>
  );
}
