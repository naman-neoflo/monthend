import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack, Typography, useSnackbar } from '@neofloai/atoms';
import { useState } from 'react';

import { reassign } from '../model/actions';
import { headLabel, liveTasks, moveCandidates, nameOf } from '../model/close';
import { useClose } from '../state/useClose';

/**
 * Moving reviews (A-04): each head lists only checker-role people who are
 * not its maker, the checker's backup first. The confirmation shows every
 * head with from and to; each move is logged and both people are notified.
 */
export function MoveReviewsDialog({ taskIds, suggested, onClose, onDone }: { taskIds: readonly string[]; suggested: string; onClose: () => void; onDone: () => void }) {
  const { state, period, run } = useClose();
  const { success } = useSnackbar();
  const tasks = liveTasks(period).filter((t) => taskIds.includes(t.id));
  const [to, setTo] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const t of tasks) {
      const options = moveCandidates(state, period, t);
      m[t.id] = options.some((u) => u.id === suggested) ? suggested : (options[0]?.id ?? '');
    }
    return m;
  });
  const [err, setErr] = useState('');
  const confirm = () => {
    for (const t of tasks) {
      const target = to[t.id] ?? '';
      if (!target) {
        setErr(`Pick who reviews ${t.account}.`);
        return;
      }
      const r = run((s, u) => reassign(s, u, t.id, 'checker', target));
      if (!r.ok) {
        setErr(r.error);
        return;
      }
    }
    success(`${tasks.length} ${tasks.length === 1 ? 'review' : 'reviews'} moved. Both checkers were notified and the move is in the audit log.`);
    onDone();
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Move reviews</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Typography variant="body2" color="text.secondary">
            Reviews move only to senior accountants who are not the maker. The current checker&apos;s backup is suggested first.
          </Typography>
          {tasks.map((t) => (
            <Stack key={t.id} spacing={1}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {headLabel(state, t)}
              </Typography>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" sx={{ minWidth: 140 }}>{`From ${nameOf(state, t.checkerId)}`}</Typography>
                <Select label="To" value={to[t.id] ?? ''} onChange={(e) => setTo((m) => Object.assign({}, m, { [t.id]: String(e.target.value) }))} sx={{ flex: 1 }}>
                  {moveCandidates(state, period, t).map((u, i) => (
                    <MenuItem key={u.id} value={u.id}>
                      {`${u.name}${i === 0 && state.users.find((x) => x.id === t.checkerId)?.backupId === u.id ? ' (backup)' : ''}`}
                    </MenuItem>
                  ))}
                </Select>
              </Stack>
            </Stack>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={confirm}>{`Move ${tasks.length} ${tasks.length === 1 ? 'review' : 'reviews'}`}</Button>
      </DialogActions>
    </Dialog>
  );
}
