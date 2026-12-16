import { useSnackbar } from '@neofloai/atoms';
import { useCallback } from 'react';

import { downloadBlob } from '@/shared/lib/download';

import { addEvidence } from '../model/actions';
import type { Evidence, LinkedType } from '../model/types';
import { useRun } from './useRun';

/** Upload files against a step, task or account, and open an evidence file. */
export function useEvidence() {
  const run = useRun();
  const { info } = useSnackbar();
  const upload = useCallback(
    (linkedType: LinkedType, linkedId: string, files: readonly File[]) => {
      let n = 0;
      for (const f of files) if (run(null, addEvidence, linkedType, linkedId, { name: f.name, size: f.size, blob: f })) n += 1;
      if (n) info(`${n} file${n === 1 ? '' : 's'} saved to evidence for ${linkedId}.`);
    },
    [run, info],
  );
  const open = useCallback(
    (e: Evidence) => {
      if (e.blob) downloadBlob(e.fileName, e.blob);
      else info(`${e.fileName} is stored at ${e.storagePath}. Sample file: the prototype holds its details, not its contents.`);
    },
    [info],
  );
  return { upload, open };
}
