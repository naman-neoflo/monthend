import { Card, CardContent, CardHeader } from '@neofloai/atoms';
import type { ReactNode } from 'react';

interface PanelProps {
  title: ReactNode;
  subheader?: ReactNode | undefined;
  action?: ReactNode | undefined;
  children: ReactNode;
  /** Children edge to edge (tables) rather than in the padded body. */
  flush?: boolean | undefined;
}

export function Panel({ title, subheader, action, children, flush }: PanelProps) {
  return (
    <Card component="section">
      <CardHeader title={title} subheader={subheader} action={action} />
      {flush ? children : <CardContent>{children}</CardContent>}
    </Card>
  );
}
