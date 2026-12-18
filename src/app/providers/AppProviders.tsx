import { NeofloThemeProvider, SnackbarProvider } from '@neofloai/atoms';
import type { ReactNode } from 'react';

import { CloseProvider } from '@/features/close';

/**
 * Every app-wide provider, in one place: the theme outermost, then
 * toasts, then the close's state, above the router so a change on one
 * screen shows on every other. A reload resets the demo.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <NeofloThemeProvider defaultMode="light">
      <SnackbarProvider>
        <CloseProvider>{children}</CloseProvider>
      </SnackbarProvider>
    </NeofloThemeProvider>
  );
}
