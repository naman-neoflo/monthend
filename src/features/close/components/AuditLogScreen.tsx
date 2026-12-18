import { Alert, Button, Card, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography, useSnackbar } from '@neofloai/atoms';
import { DownloadSimpleIcon, MagnifyingGlassIcon, PrinterIcon, ShieldCheckIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { downloadText } from '@/shared/lib/download';

import { stamp } from '../model/calendar';
import { nameOf } from '../model/close';
import { auditRows, toCsv } from '../model/exports';
import { verifyChain } from '../model/records';
import { useClose } from '../state/useClose';
import { PageIntro } from './PageIntro';

/**
 * The append-only audit trail. Each entry carries the hash of the one
 * before it, so any edit or deletion breaks the chain. There is no edit
 * or delete control anywhere.
 */
export function AuditLogScreen() {
  const { state } = useClose();
  const { success, error } = useSnackbar();
  const [q, setQ] = useState('');
  const [who, setWho] = useState('all');
  const [action, setAction] = useState('all');
  const [shown, setShown] = useState(100);
  const [oldestFirst, setOldestFirst] = useState(false);
  // Newest first by default (A-09); the toggle flips it. Ties keep the order they were written in.
  const byTime = state.audit.toSorted((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq);
  const entries = oldestFirst ? byTime : byTime.toReversed();
  const users = [...new Set(entries.map((e) => e.userId))].toSorted((a, b) => nameOf(state, a).localeCompare(nameOf(state, b)));
  const actions = [...new Set(entries.map((e) => e.action))].toSorted();
  const needle = q.trim().toLowerCase();
  const filtered = entries.filter((e) => (who === 'all' || e.userId === who) && (action === 'all' || e.action === action) && (!needle || `${e.object} ${e.objectId} ${e.action} ${e.oldValue} ${e.newValue} ${nameOf(state, e.userId)}`.toLowerCase().includes(needle)));
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title="Audit logs"
        subtitle={`${state.audit.length} entries · append-only · kept for 7 years`}
        actions={
          <>
            <Button
              variant="secondary"
              appearance="outline"
              startIcon={<ShieldCheckIcon />}
              onClick={() => {
                const r = verifyChain(state.audit);
                if (r.ok) success(`Hash chain verified: ${r.rows} entries, none altered or removed.`);
                else error(`Hash chain broken at entry ${r.seq}.`);
              }}
            >
              Verify chain
            </Button>
            <Button variant="secondary" appearance="outline" startIcon={<PrinterIcon />} onClick={() => window.print()}>
              Print
            </Button>
            <Button startIcon={<DownloadSimpleIcon />} onClick={() => downloadText(`Audit-trail-${state.now.slice(0, 10)}.csv`, toCsv(auditRows(state, oldestFirst ? filtered : filtered.toReversed())), 'text/csv')}>
              Export CSV
            </Button>
          </>
        }
      />
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
        <ToggleButtonGroup appearance="segmented" exclusive value={oldestFirst ? 'old' : 'new'} onChange={(_, v: unknown) => (v === 'old' || v === 'new' ? setOldestFirst(v === 'old') : undefined)} aria-label="Order">
          <ToggleButton value="new">Newest first</ToggleButton>
          <ToggleButton value="old">Oldest first</ToggleButton>
        </ToggleButtonGroup>
        <TextField placeholder="Search object, value or person" value={q} onChange={(e) => setQ(e.target.value)} startAdornment={<MagnifyingGlassIcon />} sx={{ minWidth: 280 }} />
        <Select label="User" value={who} onChange={(e) => setWho(String(e.target.value))} sx={{ minWidth: 200 }}>
          <MenuItem value="all">All users</MenuItem>
          {users.map((u) => (
            <MenuItem key={u} value={u}>
              {nameOf(state, u)}
            </MenuItem>
          ))}
        </Select>
        <Select label="Action" value={action} onChange={(e) => setAction(String(e.target.value))} sx={{ minWidth: 220 }}>
          <MenuItem value="all">All actions</MenuItem>
          {actions.map((a) => (
            <MenuItem key={a} value={a}>
              {a}
            </MenuItem>
          ))}
        </Select>
      </Stack>
      {filtered.length === 0 && <Alert severity="info">No entries match.</Alert>}
      <Card>
        <TableContainer>
          <Table aria-label="Audit trail">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>User</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Object</TableCell>
                <TableCell>Details</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.slice(0, shown).map((e) => (
                <TableRow key={e.id}>
                  <TableCell secondary sx={{ whiteSpace: 'nowrap' }}>
                    {stamp(e.at)}
                  </TableCell>
                  <TableCell>{nameOf(state, e.userId)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'normal' }}>{e.action}</TableCell>
                  <TableCell sx={{ whiteSpace: 'normal' }}>
                    <Typography variant="body2">{e.object}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {e.objectId}
                    </Typography>
                  </TableCell>
                  <TableCell secondary sx={{ whiteSpace: 'normal' }}>{[e.oldValue && `was ${e.oldValue}`, e.newValue].filter(Boolean).join(' → ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Stack direction="row" spacing={2} sx={{ p: 2, alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">{`Showing ${Math.min(shown, filtered.length)} of ${filtered.length}`}</Typography>
          {filtered.length > shown && (
            <Button size="sm" variant="secondary" appearance="outline" onClick={() => setShown((n) => n + 200)}>
              Show more
            </Button>
          )}
        </Stack>
      </Card>
    </Stack>
  );
}
