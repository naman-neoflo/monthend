import { Button, Card, CardContent, CardHeader, Grid, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Tag, Typography, useSnackbar } from '@neofloai/atoms';
import { DownloadSimpleIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { downloadText } from '@/shared/lib/download';

import { decideChange, setEmailPreference, toggleInAppExtra } from '../model/actions';
import { bdLabel, monthDay, stamp } from '../model/calendar';
import { nameOf } from '../model/close';
import { toCsv } from '../model/exports';
import { MANDATORY_EMAIL } from '../model/records';
import type { NoticeEvent } from '../model/types';
import { useClose } from '../state/useClose';
import { PageIntro } from './PageIntro';
import { ReasonDialog } from './ReasonDialog';
import { SettingsTemplate } from './SettingsTemplate';

const TABS = ['organisation', 'rules', 'data', 'history', 'notifications'] as const;
type TabId = (typeof TABS)[number];
const EMAIL_EVENTS: NoticeEvent[] = ['Task assigned', 'Due today', 'Overdue', 'Escalation', 'Submitted for review', 'Sent back', 'Not applicable', 'Change approval', 'Validation failed', 'Close locked', 'Reopened'];
const EXTRAS = ['All chat on my teams', 'Every status change on my accounts', 'Suggestions for my team'] as const;

function Organisation() {
  const { state } = useClose();
  return (
    <Stack spacing={3}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Companies in the close" subheader={state.scope} />
            <TableContainer>
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableCell>Code</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>Country</TableCell>
                    <TableCell>Currency</TableCell>
                    <TableCell>Materiality</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {state.companies.map((c) => (
                    <TableRow key={c.code}>
                      <TableCell>{c.code}</TableCell>
                      <TableCell>{c.name}</TableCell>
                      <TableCell secondary>{c.country}</TableCell>
                      <TableCell secondary>{c.currency}</TableCell>
                      <TableCell secondary>{c.materiality ? `$${c.materiality.toLocaleString('en-US')}` : '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Close calendar" subheader="BD0 is the last working day of the month; weekends and holidays are skipped." />
            <CardContent>
              <Stack spacing={1}>
                {state.holidays.map((h) => (
                  <Stack key={h.date} direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2">{h.name}</Typography>
                    <Typography variant="body2" color="text.secondary">{`${monthDay(h.date)} · ${h.companies.join(', ')}`}</Typography>
                  </Stack>
                ))}
                <Typography variant="body2" color="text.secondary" sx={{ pt: 1 }}>
                  Pre-close BD-3 to BD0 · TB pull BD+1 · refresh BD+4 at 4 PM · target lock BD+5.
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      <Card>
        <CardHeader title="Users and roles" subheader={`${state.users.length} people · SSO with MFA in production; the profile switcher stands in for it here`} />
        <TableContainer>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Title</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Teams</TableCell>
                <TableCell>Checklist role</TableCell>
                <TableCell>Backup</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {state.users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.name}</TableCell>
                  <TableCell secondary>{u.title}</TableCell>
                  <TableCell>
                    <Tag size="sm" variant={u.role === 'External' ? 'warning' : u.role === 'Controller' || u.role === 'CFO' ? 'primary' : 'secondary'} label={u.role} />
                  </TableCell>
                  <TableCell secondary>{u.teams.map((t) => state.teams.find((x) => x.id === t)?.name ?? t).join(', ') || '—'}</TableCell>
                  <TableCell secondary>{u.checklistRole}</TableCell>
                  <TableCell secondary>{u.backupId ? nameOf(state, u.backupId) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Upload responsibility" />
            <TableContainer>
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableCell>Data</TableCell>
                    <TableCell>Responsible</TableCell>
                    <TableCell>Due</TableCell>
                    <TableCell>Backup</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {state.uploads.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>{u.data}</TableCell>
                      <TableCell secondary>{nameOf(state, u.responsibleId)}</TableCell>
                      <TableCell secondary>{bdLabel(u.dueBd)}</TableCell>
                      <TableCell secondary>{nameOf(state, u.backupId)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Approval matrix" />
            <TableContainer>
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableCell>What</TableCell>
                    <TableCell>Approver</TableCell>
                    <TableCell>Backup</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {state.approvals.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.item}</TableCell>
                      <TableCell secondary>{nameOf(state, a.approverId)}</TableCell>
                      <TableCell secondary>{nameOf(state, a.backupId)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}

function DataSystem() {
  const { state } = useClose();
  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Card sx={{ height: '100%' }}>
          <CardHeader title="Connections" subheader="Read-only: the close never posts to the ERP." />
          <CardContent>
            <Stack spacing={1.5}>
              {state.connections.map((c) => (
                <Stack key={c.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Stack sx={{ flex: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {c.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{`${c.detail}${c.lastSync ? ` · last sync ${stamp(c.lastSync)}` : ''}`}</Typography>
                  </Stack>
                  <Tag size="sm" variant={c.status === 'Error' ? 'error' : 'success'} label={c.status} />
                </Stack>
              ))}
              <Typography variant="body2" color="text.secondary">{`Account mapping: ${state.accounts.length} mapped accounts (${state.erpAccountCount.toLocaleString('en-US')} ERP accounts roll up to them).`}</Typography>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Card sx={{ height: '100%' }}>
          <CardHeader title="Schedules" />
          <CardContent>
            <Stack spacing={1}>
              {state.schedules.map((s) => (
                <Stack key={s.job} direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2">{s.label}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {s.when}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={12}>
        <Card>
          <CardHeader title="Security and retention" />
          <CardContent>
            <Stack component="ul" spacing={0.75} sx={{ pl: 2.5, m: 0 }}>
              {[
                'Sign-in with company SSO and MFA; sessions end after 30 minutes idle.',
                'Role-based access: each person sees their own teams; externals see only files shared with them, for 7 days, after an MFA code.',
                'Maker and checker must differ on every account (checked on every assignment).',
                'Audit trail is append-only and hash-chained; records and evidence kept for 7 years.',
                'Evidence files are fingerprinted (SHA-256) on upload.',
              ].map((t) => (
                <Typography key={t} component="li" variant="body2">
                  {t}
                </Typography>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

function History() {
  const { state, user, run } = useClose();
  const { success, error } = useSnackbar();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };
  return (
    <Card>
      <CardHeader
        title="Change history and approvals"
        subheader="Every change to settings and the template, who asked and who approved."
        action={
          <Button size="sm" variant="secondary" appearance="outline" startIcon={<DownloadSimpleIcon />} onClick={() => downloadText('Change-history.csv', toCsv([['Id', 'Requested', 'Object', 'Change', 'Old', 'New', 'Scope', 'Requested by', 'Approver', 'Status', 'Decided', 'Reason'], ...state.changes.map((c) => [c.id, c.at, c.object, c.change, c.oldValue, c.newValue, c.scope, nameOf(state, c.requestedBy), nameOf(state, c.approverId), c.status, c.decidedAt ?? '', c.reason ?? ''])]), 'text/csv')}>
            Export
          </Button>
        }
      />
      <TableContainer>
        <Table aria-label="Change history">
          <TableHead>
            <TableRow>
              <TableCell>Requested</TableCell>
              <TableCell>Change</TableCell>
              <TableCell>From → to</TableCell>
              <TableCell>Scope</TableCell>
              <TableCell>By</TableCell>
              <TableCell>Approver</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {state.changes.map((c) => (
              <TableRow key={c.id}>
                <TableCell secondary sx={{ whiteSpace: 'nowrap' }}>
                  {stamp(c.at)}
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{c.change}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {c.object}
                  </Typography>
                </TableCell>
                <TableCell secondary>{`${c.oldValue} → ${c.newValue}`}</TableCell>
                <TableCell secondary>{c.scope}</TableCell>
                <TableCell secondary>{nameOf(state, c.requestedBy)}</TableCell>
                <TableCell secondary>{nameOf(state, c.approverId)}</TableCell>
                <TableCell>
                  {c.status === 'Pending' && c.approverId === user.id ? (
                    <Stack direction="row" spacing={0.5}>
                      <Button size="sm" onClick={() => act((s, u) => decideChange(s, u, c.id, true), 'Approved and applied.')}>
                        Approve
                      </Button>
                      <Button size="sm" variant="secondary" appearance="outline" onClick={() => setRejecting(c.id)}>
                        Reject
                      </Button>
                    </Stack>
                  ) : (
                    <Tag size="sm" variant={c.status === 'Approved' ? 'success' : c.status === 'Rejected' ? 'error' : 'warning'} label={c.status} />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <ReasonDialog open={rejecting !== null} title="Reject change" label="Reason" confirm="Reject" onClose={() => setRejecting(null)} onConfirm={(reason) => (rejecting ? act((s, u) => decideChange(s, u, rejecting, false, reason), 'Rejected.') : false)} />
    </Card>
  );
}

function Notifications() {
  const { state, user, run } = useClose();
  const { success, error } = useSnackbar();
  const pref = state.preferences.find((p) => p.userId === user.id);
  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Card sx={{ height: '100%' }}>
          <CardHeader title="Email" subheader="Everything also shows in the app. Overdue and escalation emails cannot be switched off." />
          <CardContent>
            <Stack spacing={0.5}>
              {EMAIL_EVENTS.map((ev) => {
                const mandatory = MANDATORY_EMAIL.includes(ev);
                return (
                  <Switch
                    key={ev}
                    label={mandatory ? `${ev} (always on)` : ev}
                    checked={mandatory || !(pref?.emailOff ?? []).includes(ev)}
                    disabled={mandatory}
                    onChange={(e) => {
                      const r = run((s, u) => setEmailPreference(s, u, ev, e.target.checked));
                      if (r.ok) success(`${ev} emails ${e.target.checked ? 'on' : 'off'}.`);
                      else error(r.error);
                    }}
                  />
                );
              })}
            </Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Card sx={{ height: '100%' }}>
          <CardHeader title="In the app" subheader="Extra notices beyond the ones for your own work." />
          <CardContent>
            <Stack spacing={0.5}>
              {EXTRAS.map((x) => (
                <Switch key={x} label={x} checked={(pref?.extraInApp ?? []).includes(x)} onChange={() => run((s, u) => toggleInAppExtra(s, u, x))} />
              ))}
              <Typography variant="body2" color="text.secondary" sx={{ pt: 1 }}>
                A daily summary email goes out each business morning during the close. Repeated alerts about the same item are sent once.
              </Typography>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

/** Settings in five tabs; every change to the close's rules goes through approval. */
export function SettingsScreen() {
  const { state, user } = useClose();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: TabId = TABS.find((t) => t === raw) ?? 'organisation';
  const pending = state.changes.filter((c) => c.status === 'Pending' && c.approverId === user.id).length;
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro title="Settings" subtitle={`${state.companyName} · ${state.scope}`} />
      <Tabs value={tab} onChange={(_, v: unknown) => setParams(typeof v === 'string' ? { tab: v } : {})} aria-label="Settings sections">
        <Tab value="organisation" label="Organisation" />
        <Tab value="rules" label="Accounting rules" />
        <Tab value="data" label="Data & system" />
        <Tab value="history" label={pending ? `Changes & approvals (${pending})` : 'Changes & approvals'} />
        <Tab value="notifications" label="My notifications" />
      </Tabs>
      {tab === 'organisation' && <Organisation />}
      {tab === 'rules' && <SettingsTemplate />}
      {tab === 'data' && <DataSystem />}
      {tab === 'history' && <History />}
      {tab === 'notifications' && <Notifications />}
    </Stack>
  );
}
