import { Alert, Box, Button, Card, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Menu, MenuItem, Select, Stack, Step, StepLabel, Stepper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { ArrowsClockwiseIcon, CaretDownIcon, UploadSimpleIcon } from '@neofloai/atoms/icons';
import { useRef, useState } from 'react';

import { mapAccounts, pullTb, receiveFile } from '../model/actions';
import { stamp } from '../model/calendar';
import { nameOf, periodLabel } from '../model/close';
import { canPullTb, canUpload } from '../model/access';
import { sampleFiles } from '../model/samples';
import type { Account, InboxItem, TeamId } from '../model/types';
import { useClose } from '../state/useClose';
import { INBOX_TAG } from './display';
import { PageIntro } from './PageIntro';
import { StatTile } from './StatTile';

const LINES: { value: NonNullable<Account['line']>; label: string }[] = [
  { value: 'other-nca', label: 'Other non-current assets' },
  { value: 'prepaid', label: 'Prepaid and other current assets' },
  { value: 'ar', label: 'Accounts receivable' },
  { value: 'accrued', label: 'Accrued liabilities' },
  { value: 'ap', label: 'Accounts payable' },
  { value: 'other-ncl', label: 'Other non-current liabilities' },
];

interface MapRow {
  code: string;
  name: string;
  team: TeamId;
  line: NonNullable<Account['line']>;
}

function MapDialog({ item, onClose }: { item: InboxItem; onClose: () => void }) {
  const { state, run } = useClose();
  const { success, error } = useSnackbar();
  const company = /([A-Z]{2}-\d{2})/.exec(item.title)?.[1] ?? 'US-01';
  const [rows, setRows] = useState<MapRow[]>(() => (item.fix?.accounts ?? []).map((code) => ({ code, name: code.startsWith('1') ? 'Intercompany receivable' : 'Intercompany payable', team: 'intercompany', line: code.startsWith('1') ? 'prepaid' : 'accrued' })));
  const patch = (i: number, p: Partial<MapRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{item.fix?.label ?? 'Map accounts'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {`Map each new ${company} account to a statement line and a team. The team's owner becomes maker and its manager checker; the held file then processes automatically.`}
          </Typography>
          {rows.map((r, i) => (
            <Grid key={r.code} container spacing={1.5} sx={{ alignItems: 'flex-end' }}>
              <Grid size={{ xs: 12, md: 1.5 }}>
                <Typography variant="body1" sx={{ fontWeight: 600, pb: 1 }}>
                  {r.code}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField label="Account name" value={r.name} onChange={(e) => patch(i, { name: e.target.value })} fullWidth />
              </Grid>
              <Grid size={{ xs: 6, md: 3.5 }}>
                <Select label="Statement line" value={r.line} onChange={(e) => patch(i, { line: LINES.find((l) => l.value === e.target.value)?.value ?? r.line })} fullWidth>
                  {LINES.map((l) => (
                    <MenuItem key={l.value} value={l.value}>
                      {l.label}
                    </MenuItem>
                  ))}
                </Select>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Select label="Team" value={r.team} onChange={(e) => patch(i, { team: state.teams.find((t) => t.id === e.target.value)?.id ?? r.team })} fullWidth>
                  {state.teams.map((t) => (
                    <MenuItem key={t.id} value={t.id}>
                      {t.name}
                    </MenuItem>
                  ))}
                </Select>
              </Grid>
            </Grid>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            const maps = rows.map((r) => {
              const team = state.teams.find((t) => t.id === r.team);
              const makerId = team?.ownerId ?? '';
              const checkerId = team && team.managerId !== makerId ? team.managerId : 'mchen';
              return { code: r.code, name: r.name, company, team: r.team, makerId, checkerId, line: r.line };
            });
            const res = run((s, u) => mapAccounts(s, u, maps));
            if (res.ok) {
              success(res.info ?? 'Mapped.');
              onClose();
            } else error(res.error);
          }}
        >
          Map and process
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * Every file the close receives — ERP pulls, uploads, feeds — with what
 * happened to it: received, validated, checked, points suggested, released.
 */
export function DataInboxScreen() {
  const { state, period, user, run } = useClose();
  const { success, error, info } = useSnackbar();
  const input = useRef<HTMLInputElement>(null);
  const [sampleAnchor, setSampleAnchor] = useState<HTMLElement | null>(null);
  const [mapping, setMapping] = useState<InboxItem | null>(null);
  const items = state.inbox.filter((i) => i.periodId === period.id).toSorted((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));
  const tbItems = items.filter((i) => i.kind === 'Trial balance' && i.status !== 'Scheduled');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((i) => i.id === selectedId) ?? tbItems[tbItems.length - 1] ?? items[0];
  // A-02: Pull trial balance now is the Controller's; Upload file is for upload owners, GL accountants and the Controller.
  const canPull = canPullTb(user);
  const upload = canUpload(state, user);
  const canMap = canPull || user.role === 'ERP / IT' || user.teams.includes('gl');
  const samples = sampleFiles(state, period);
  const locked = period.status === 'Locked';
  const count = (s: InboxItem['status']) => items.filter((i) => i.status === s).length;
  const report = (r: ReturnType<typeof run>, ok: string) => {
    if (r.ok) (/failed|rejected/i.test(r.info ?? '') ? error : r.info?.startsWith('Held') ? info : success)(r.info ?? ok);
    else error(r.error);
  };

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title="Data inbox"
        subtitle={`${periodLabel(period)} · every file the close receives and what happened to it. Nothing is changed in the ERP.`}
        actions={
          upload && !locked ? (
            <>
              <Button variant="secondary" appearance="outline" endIcon={<CaretDownIcon />} onClick={(e) => setSampleAnchor(e.currentTarget)}>
                Sample files
              </Button>
              <Button variant={canPull ? 'secondary' : 'primary'} appearance={canPull ? 'outline' : 'contained'} startIcon={<UploadSimpleIcon />} onClick={() => input.current?.click()}>
                Upload file
              </Button>
              {canPull && (
                <Button startIcon={<ArrowsClockwiseIcon />} onClick={() => report(run((s, u) => pullTb(s, u, period.id, tbItems.length > 0)), 'Trial balance pulled.')}>
                  Pull trial balance now
                </Button>
              )}
            </>
          ) : undefined
        }
      />
      <input
        ref={input}
        type="file"
        accept=".csv,.txt,.xlsx,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          void f.text().then((text) => report(run((s, u) => receiveFile(s, u, period.id, f.name, f.size, f.name.toLowerCase().endsWith('.csv') || f.name.toLowerCase().endsWith('.txt') ? text : '')), 'File received.'));
        }}
      />
      <Menu anchorEl={sampleAnchor} open={sampleAnchor !== null} onClose={() => setSampleAnchor(null)} slotProps={{ paper: { sx: { maxWidth: 440 } } }}>
        {samples.map((s) => (
          <MenuItem
            key={s.id}
            onClick={() => {
              setSampleAnchor(null);
              report(run((st, u) => receiveFile(st, u, period.id, s.name, s.text.length, s.text)), 'File received.');
            }}
            sx={{ whiteSpace: 'normal', display: 'block' }}
          >
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {s.label}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {s.detail}
            </Typography>
          </MenuItem>
        ))}
      </Menu>
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Files received" value={items.filter((i) => i.status !== 'Scheduled').length} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Processed" value={count('Processed')} tone="success" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Needs attention" value={count('Needs attention') + count('Failed')} tone={count('Needs attention') + count('Failed') ? 'warning' : 'default'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Scheduled" value={count('Scheduled')} />
        </Grid>
      </Grid>
      {items
        .filter((i) => i.status === 'Needs attention' || i.status === 'Failed')
        .map((i) => (
          <Alert
            key={i.id}
            severity={i.status === 'Failed' ? 'error' : 'warning'}
            title={`${i.title}: ${i.status === 'Failed' ? 'rejected' : 'needs attention'}`}
            action={
              i.fix?.action === 'map' && canMap ? (
                <Button size="sm" onClick={() => setMapping(i)}>
                  {i.fix.label}
                </Button>
              ) : undefined
            }
          >
            {i.attention ?? i.steps.find((s) => s.state === 'failed')?.detail ?? ''}
          </Alert>
        ))}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card>
            <TableContainer>
              <Table aria-label="Files">
                <TableHead>
                  <TableRow>
                    <TableCell>File</TableCell>
                    <TableCell>Source</TableCell>
                    <TableCell>Received</TableCell>
                    <TableCell>Size</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography variant="body2" color="text.secondary">
                          No files yet. The trial balance is pulled from the ERP on BD+1.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                  {items.map((i) => (
                    <TableRow key={i.id} hover selected={i.id === selected?.id} onClick={() => setSelectedId(i.id)} sx={{ cursor: 'pointer' }}>
                      <TableCell sx={{ whiteSpace: 'normal' }}>
                        <Stack spacing={0.25}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {i.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {i.kind}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell secondary sx={{ whiteSpace: 'normal' }}>{i.source}</TableCell>
                      <TableCell secondary sx={{ whiteSpace: 'normal' }}>{stamp(i.receivedAt)}</TableCell>
                      <TableCell secondary>{i.size}</TableCell>
                      <TableCell sx={{ whiteSpace: 'normal' }}>
                        <Tag size="sm" variant={INBOX_TAG[i.status]} label={i.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={2}>
            {selected && (
              <Card>
                <CardHeader title={selected.title} subheader={`${selected.source} · ${stamp(selected.receivedAt)}`} />
                <CardContent>
                  <Stepper orientation="vertical" activeStep={-1}>
                    {selected.steps.map((s) => (
                      <Step key={s.label} completed={s.state === 'done'}>
                        <StepLabel error={s.state === 'failed'} optional={<Typography variant="caption" color="text.secondary">{`${s.detail}${s.at ? ` · ${stamp(s.at)}` : ''}`}</Typography>}>
                          {s.label}
                        </StepLabel>
                      </Step>
                    ))}
                  </Stepper>
                  {selected.tbLoadId && (
                    <Box sx={{ mt: 2 }}>
                      {period.tbLoads
                        .filter((l) => l.id === selected.tbLoadId)
                        .map((l) => (
                          <Stack key={l.id} spacing={0.5}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{`Version ${l.version} · ${l.status} · loaded by ${nameOf(state, l.loadedBy)}`}</Typography>
                            {l.checks.map((c) => (
                              <Typography key={c.id} variant="caption" color={c.passed ? 'text.secondary' : 'error'}>
                                {`${c.passed ? '✓' : '✕'} ${c.label}: ${c.detail}`}
                              </Typography>
                            ))}
                          </Stack>
                        ))}
                    </Box>
                  )}
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader title="Processing rules" />
              <CardContent>
                <Stack component="ul" spacing={0.75} sx={{ pl: 2.5, m: 0 }}>
                  {[
                    'The TB is pulled from the ERP on BD+1 and refreshed automatically on BD+4 at 4 PM.',
                    'A TB must balance, be for this period, have every account mapped and cover every company in the close; otherwise it is rejected with the reason.',
                    'A reloaded TB becomes a new version. Owners of accounts that moved are told, and new findings come in as follow-up suggestions.',
                    'Files with unmapped accounts are held, never half-loaded. Mapping them processes the file automatically.',
                    'Each file and each step is in the audit trail.',
                  ].map((t) => (
                    <Typography key={t} component="li" variant="body2">
                      {t}
                    </Typography>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        </Grid>
      </Grid>
      {mapping && <MapDialog item={mapping} onClose={() => setMapping(null)} />}
    </Stack>
  );
}
