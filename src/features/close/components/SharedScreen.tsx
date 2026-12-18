import { Alert, Button, Card, CardContent, CardHeader, Checkbox, Grid, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { FileIcon, ShieldCheckIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { activeShares, passMfa, revokeShare, share } from '../model/actions';
import { stamp } from '../model/calendar';
import { liveTasks, nameOf } from '../model/close';
import { useClose } from '../state/useClose';
import { PageIntro } from './PageIntro';

function ExternalView() {
  const { state, user, run } = useClose();
  const { error, success } = useSnackbar();
  const [code, setCode] = useState('');
  const passed = state.mfaPassed.includes(user.id);
  const shares = activeShares(state, user.id);
  if (!passed) {
    return (
      <Card sx={{ maxWidth: 440 }}>
        <CardHeader title="Verify it is you" subheader="Enter the 6-digit code from your authenticator app." />
        <CardContent>
          <Stack
            component="form"
            spacing={2}
            onSubmit={(e) => {
              e.preventDefault();
              const r = run((s, u) => passMfa(s, u, code));
              if (r.ok) success('Verified.');
              else error(r.error);
            }}
          >
            <TextField label="Code" value={code} onChange={(e) => setCode(e.target.value)} />
            <Button type="submit" startIcon={<ShieldCheckIcon />}>
              Verify
            </Button>
            <Typography variant="caption" color="text.secondary">
              Demo: any six digits work.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="Documents shared with you" subheader="Read-only. Access ends automatically." />
      {shares.length === 0 ? (
        <CardContent>
          <Alert severity="info">Nothing is shared with you right now.</Alert>
        </CardContent>
      ) : (
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Document</TableCell>
                <TableCell>Shared by</TableCell>
                <TableCell>Shared</TableCell>
                <TableCell>Access ends</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shares.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <FileIcon />
                      <span>{s.name}</span>
                    </Stack>
                  </TableCell>
                  <TableCell secondary>{nameOf(state, s.sharedBy)}</TableCell>
                  <TableCell secondary>{stamp(s.at)}</TableCell>
                  <TableCell secondary>{stamp(s.expires)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}

function InternalView() {
  const { state, period, user, run } = useClose();
  const { success, error } = useSnackbar();
  const externals = state.users.filter((u) => u.role === 'External');
  const [ext, setExt] = useState(externals[0]?.id ?? '');
  const [days, setDays] = useState('7');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const canShare = user.role === 'Controller' || user.role === 'CFO';
  const docs = liveTasks(period).flatMap((t) => t.points.flatMap((p) => p.evidence.map((e) => ({ taskId: t.id, evidenceId: e.id, name: e.name, account: t.account }))));
  const current = state.shares.filter((s) => s.expires > state.now);
  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, lg: 7 }}>
        <Card>
          <CardHeader title="Share evidence with an external user" subheader="Auditors and advisers see only what is shared, after MFA, for a limited time." />
          <CardContent>
            {!canShare && <Alert severity="info">Only the Controller or the CFO shares with external users.</Alert>}
            {canShare && (
              <Stack spacing={2}>
                <Stack direction="row" spacing={1.5}>
                  <Select label="Share with" value={ext} onChange={(e) => setExt(String(e.target.value))} sx={{ minWidth: 240 }}>
                    {externals.map((u) => (
                      <MenuItem key={u.id} value={u.id}>{`${u.name} · ${u.title}`}</MenuItem>
                    ))}
                  </Select>
                  <Select label="For" value={days} onChange={(e) => setDays(String(e.target.value))} sx={{ minWidth: 120 }}>
                    {['1', '3', '7'].map((d) => (
                      <MenuItem key={d} value={d}>{`${d} day${d === '1' ? '' : 's'}`}</MenuItem>
                    ))}
                  </Select>
                </Stack>
                <Stack spacing={0.25} sx={{ maxHeight: 320, overflowY: 'auto' }}>
                  {docs.slice(0, 60).map((d) => (
                    <Checkbox
                      key={d.evidenceId}
                      label={`${d.account} · ${d.name}`}
                      checked={picked.has(d.evidenceId)}
                      onChange={(e) => setPicked((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.add(d.evidenceId);
                        else n.delete(d.evidenceId);
                        return n;
                      })}
                    />
                  ))}
                </Stack>
                <Button
                  onClick={() => {
                    const r = run((s, u) => share(s, u, ext, docs.filter((d) => picked.has(d.evidenceId)), Number(days)));
                    if (r.ok) {
                      success(r.info ?? 'Shared.');
                      setPicked(new Set());
                    } else error(r.error);
                  }}
                >
                  {`Share ${picked.size || ''} document${picked.size === 1 ? '' : 's'}`}
                </Button>
              </Stack>
            )}
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, lg: 5 }}>
        <Card>
          <CardHeader title="Active shares" />
          <CardContent>
            <Stack spacing={1.5}>
              {current.length === 0 && <Typography variant="body2" color="text.secondary">Nothing is shared.</Typography>}
              {current.map((s) => (
                <Stack key={s.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Stack sx={{ flex: 1 }}>
                    <Typography variant="body2">{s.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{`${nameOf(state, s.userId)} · until ${stamp(s.expires)}`}</Typography>
                  </Stack>
                  {canShare && (
                    <Button size="sm" variant="secondary" appearance="text" onClick={() => {
                      const r = run((st, u) => revokeShare(st, u, s.id));
                      if (r.ok) success('Access removed.');
                      else error(r.error);
                    }}>
                      Revoke
                    </Button>
                  )}
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

/** External sharing: what externals see after MFA, and where the Controller shares. */
export function SharedScreen() {
  const { user } = useClose();
  const external = user.role === 'External';
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro title={external ? 'Shared with you' : 'External sharing'} subtitle={external ? `${user.name} · ${user.title}` : 'Time-limited, read-only access for auditors and advisers.'} />
      {external ? <ExternalView /> : <InternalView />}
    </Stack>
  );
}
