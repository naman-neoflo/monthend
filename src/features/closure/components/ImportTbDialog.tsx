import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@neofloai/atoms';
import { useState } from 'react';

import { downloadText } from '@/shared/lib/download';
import { readSheet } from '@/shared/lib/readSheet';

import { importTrialBalance } from '../model/actions';
import type { TbLine } from '../model/actions';
import { fileStem } from '../model/exports';
import { parseTrialBalance, sampleTrialBalance } from '../model/trialBalance';
import { useClosure } from '../state/useClosure';
import { FilePicker } from './FilePicker';
import { useRun } from './useRun';

/** Loads GL balances from a trial balance file (CSV or Excel). */
export function ImportTbDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, period } = useClosure();
  const run = useRun();
  const [file, setFile] = useState('');
  const [lines, setLines] = useState<TbLine[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const known = new Set(period.recs.map((r) => r.accountNumber));
  const matched = lines.filter((l) => known.has(l.account)).length;
  const unknown = [...new Set(lines.filter((l) => !known.has(l.account)).map((l) => l.account))];
  const close = () => {
    setFile('');
    setLines([]);
    setErrors([]);
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle onClose={close} subtitle="Account plus Balance, or Account plus Debit and Credit. CSV or .xlsx.">
        Import trial balance
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          <FilePicker
            zone
            multiple={false}
            accept=".csv,.xlsx"
            label={file || 'Choose a trial balance file'}
            onFiles={(fs) => {
              const f = fs[0];
              if (!f) return;
              setFile(f.name);
              readSheet(f)
                .then((rows) => {
                  const parsed = parseTrialBalance(rows);
                  setLines(parsed.lines);
                  setErrors(parsed.errors);
                })
                .catch((e: unknown) => setErrors([e instanceof Error ? e.message : 'Could not read the file.']));
            }}
          />
          <Button
            size="sm"
            variant="secondary"
            appearance="text"
            onClick={() => downloadText(`TB_${fileStem(period)}.csv`, sampleTrialBalance(state.accounts, period.recs), 'text/csv')}
          >
            Download a sample in this format (current GL balances)
          </Button>
          {errors.length > 0 && <Alert severity="error" title="Some rows could not be read">{errors.slice(0, 5).join(' ')}</Alert>}
          {lines.length > 0 && (
            <Alert severity={unknown.length ? 'warning' : 'success'} title={`${matched} of ${period.recs.length} tracker accounts found`}>
              {unknown.length > 0 ? `Not in the account list, so not loaded: ${unknown.join(', ')}. Add them with + Add account first.` : 'Every row matches an account.'}
            </Alert>
          )}
          <Typography variant="body2" color="text.secondary">
            Accounts whose GL balance changes lose their sign-offs, because the reconciliation no longer ties.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={close}>
          Cancel
        </Button>
        <Button
          disabled={matched === 0}
          onClick={() => {
            if (run(`Trial balance loaded: ${matched} accounts.`, importTrialBalance, lines, file)) close();
          }}
        >
          Load balances
        </Button>
      </DialogActions>
    </Dialog>
  );
}
