import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, Stack, TextField } from '@neofloai/atoms';
import { useState } from 'react';

import { addAccount } from '../model/actions';
import { useRun } from './useRun';

const CATEGORIES = ['Asset', 'Liability', 'Equity'];

/** Adds a balance sheet account to the list and to the open period's tracker. */
export function AddAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const run = useRun();
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Asset');
  const [source, setSource] = useState('');
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle onClose={onClose} subtitle="Added to the account list for future periods and to the open period's tracker.">
        Add account
      </DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          <Stack direction="row" sx={{ gap: 2 }}>
            <TextField label="Account #" value={number} onChange={(e) => setNumber(e.target.value)} sx={{ width: 140 }} autoFocus />
            <TextField label="Account name" value={name} onChange={(e) => setName(e.target.value)} fullWidth />
          </Stack>
          <Stack direction="row" sx={{ gap: 2 }}>
            <Select label="Category" value={category} onChange={(e) => setCategory(String(e.target.value))} sx={{ width: 180 }}>
              {CATEGORIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {c}
                </MenuItem>
              ))}
            </Select>
            <TextField label="Support source" value={source} onChange={(e) => setSource(e.target.value)} fullWidth placeholder="e.g. Bank statement" />
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!number.trim() || !name.trim() || !source.trim()}
          onClick={() => {
            if (run(`Account ${number.trim()} added.`, addAccount, { number: number.trim(), name: name.trim(), category, source: source.trim() })) onClose();
          }}
        >
          Add account
        </Button>
      </DialogActions>
    </Dialog>
  );
}
