import { useState } from 'react';
import type { ReactNode } from 'react';

import { changesBetween, hasChanges } from '../model/events';
import type { ChangeSet } from '../model/events';
import type { Result } from '../model/types';
import { useClosure } from '../state/useClosure';
import { ChangePreviewDialog } from './ChangePreviewDialog';

/**
 * Guards a change to a published calendar: when it would move a date or an
 * owner, shows who is affected and asks for a reason first; otherwise it
 * saves straight away.
 */
export function usePublishedChange(): { request: (preview: Result, commit: (reason: string) => boolean) => void; dialog: ReactNode } {
  const { state, period } = useClosure();
  const [pending, setPending] = useState<{ changes: ChangeSet; commit: (reason: string) => boolean } | null>(null);
  const request = (preview: Result, commit: (reason: string) => boolean) => {
    const changes = preview.ok ? changesBetween(state, preview.state) : { dates: [], owners: [] };
    if (period.status !== 'published' || !hasChanges(changes)) commit('');
    else setPending({ changes, commit });
  };
  const dialog = pending ? (
    <ChangePreviewDialog
      changes={pending.changes}
      onClose={() => setPending(null)}
      onConfirm={(reason) => {
        if (pending.commit(reason)) setPending(null);
      }}
    />
  ) : null;
  return { request, dialog };
}
