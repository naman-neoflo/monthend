import { Alert, Button, Card, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Select, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { DownloadSimpleIcon, PlusIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { paths } from '@/shared/config/paths';
import { downloadText } from '@/shared/lib/download';

import { decideChange, setEmailPreference, toggleInAppExtra } from '../model/actions';
import { settingsTabs } from '../model/access';
import type { SettingsTab } from '../model/access';
import { monthDay, stamp } from '../model/calendar';
import { closeCompanies, nameOf, scopeLabel } from '../model/close';
import { toCsv } from '../model/exports';
import { MANDATORY_EMAIL } from '../model/records';
import type { NoticeEvent } from '../model/types';
import { useClose } from '../state/useClose';
import { addCompany } from '../model/users';
import type { CompanyInput } from '../model/users';
import { PageIntro } from './PageIntro';
import { ReasonDialog } from './ReasonDialog';
import { SettingsPeople } from './SettingsPeople';
import { SettingsTemplate } from './SettingsTemplate';

const EMAIL_EVENTS: NoticeEvent[] = ['Task assigned', 'Due today', 'Overdue', 'Escalation', 'Submitted for review', 'Sent back', 'Not applicable', 'Change approval', 'Validation failed', 'Close locked', 'Reopened'];
const EXTRAS = ['All chat on my teams', 'Every status change on my accounts', 'Suggestions for my team'] as const;

function CompanyDialog({ onClose }: { onClose: () => void }) {
  const { state, period, run } = useClose();
  const { success } = useSnackbar();
  const next = nextMonth(period.monthEnd.slice(0, 7));
  const [f, setF] = useState<CompanyInput>({ code: '', name: '', country: '', currency: '', parent: 'US-01', inClose: true, materiality: undefined, holidayCalendar: 'United States', firstClose: next });
  const [err, setErr] = useState('');
  const set = (patch: Partial<CompanyInput>) => setF((x) => Object.assign({}, x, patch));
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Add company</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Code" placeholder="UK-02" value={f.code} onChange={(e) => set({ code: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 8 }}>
              <TextField label="Legal name" value={f.name} onChange={(e) => set({ name: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Country" value={f.country} onChange={(e) => set({ country: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Currency" placeholder="GBP" value={f.currency} onChange={(e) => set({ currency: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Select label="Parent company" value={f.parent ?? ''} onChange={(e) => set({ parent: String(e.target.value) })} fullWidth>
                <MenuItem value="">None</MenuItem>
                {state.companies.map((c) => (
                  <MenuItem key={c.code} value={c.code}>{`${c.code} ${c.name}`}</MenuItem>
                ))}
              </Select>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Materiality (optional)" value={f.materiality === undefined ? '' : String(f.materiality)} onChange={(e) => set({ materiality: e.target.value ? Number(e.target.value.replace(/[^0-9]/g, '')) : undefined })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Holiday calendar" value={f.holidayCalendar} onChange={(e) => set({ holidayCalendar: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="First close month" type="month" value={f.firstClose} onChange={(e) => set({ firstClose: e.target.value })} fullWidth />
            </Grid>
          </Grid>
          <Switch label="In the close" checked={f.inClose} onChange={(e) => set({ inClose: e.target.checked })} />
          <Typography variant="body2" color="text.secondary">
            Saving is your Controller approval. The company joins from the first close month, never mid-close. With two or more companies in the close, intercompany tasks and rules switch on and the top bar shows Consolidated · N entities.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            const r = run((s, u) => addCompany(s, u, f));
            if (!r.ok) {
              setErr(r.error);
              return;
            }
            success(r.info ?? 'Company added.');
            onClose();
          }}
        >
          Approve and add
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function nextMonth(ym: string): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

function Organization() {
  const { state, period, user } = useClose();
  const [adding, setAdding] = useState(false);
  return (
    <Stack spacing={3}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader
              title="Companies"
              subheader={`${scopeLabel(state, period)} · ${closeCompanies(state, period).length} in this close`}
              action={
                user.role === 'Controller' && (
                  <Button size="sm" startIcon={<PlusIcon />} onClick={() => setAdding(true)}>
                    Add company
                  </Button>
                )
              }
            />
            <TableContainer>
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableCell>Code</TableCell>
                    <TableCell>Legal name</TableCell>
                    <TableCell>Currency</TableCell>
                    <TableCell>In close</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {state.companies.map((c) => (
                    <TableRow key={c.code}>
                      <TableCell>{c.code}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{c.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{`${c.country}${c.parent ? ` · parent ${c.parent}` : ''}${c.materiality ? ` · materiality $${c.materiality.toLocaleString('en-US')}` : ''}`}</Typography>
                      </TableCell>
                      <TableCell secondary>{c.currency}</TableCell>
                      <TableCell secondary>{c.inClose ? `Yes, from ${c.firstClose}` : 'No'}</TableCell>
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
                    <Typography variant="body2" color="text.secondary">{monthDay(h.date)}</Typography>
                  </Stack>
                ))}
                <Typography variant="body2" color="text.secondary" sx={{ pt: 1 }}>
                  Pre-close BD-3 to BD0 · TB pull BD+1 · refresh BD+4 at 4 PM · target lock BD+5. Approvals follow fixed role rules: the Controller releases, gives second sign-off and approves Not applicable on key controls; the CFO gives final approval; when an approver is away, their backup acts.
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      <SettingsPeople />
      {adding && <CompanyDialog onClose={() => setAdding(false)} />}
    </Stack>
  );
}

function DataSystem() {
  const { state, user, reset } = useClose();
  const { success } = useSnackbar();
  const navigate = useNavigate();
  return (
    <Grid container spacing={3}>
      {user.role === 'Controller' && (
        <Grid size={12}>
          <Alert
            severity="info"
            action={
              <Button
                size="sm"
                variant="secondary"
                appearance="outline"
                onClick={() => {
                  reset();
                  success('Demo data reset to BD+3, Thursday December 3, 8:30 AM.');
                  void navigate(paths.dashboard);
                }}
              >
                Reset demo data
              </Button>
            }
          >
            Demo data is saved in this browser, so a refresh keeps your work and the chosen profile. Reset demo data starts the demo fresh.
          </Alert>
        </Grid>
      )}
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
                'Role-based access on the menu, every page and every task link: each person sees their own work and teams; externals see only files shared with them, until their end date, after an MFA code.',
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
                <TableCell secondary sx={{ whiteSpace: 'normal' }}>{`${c.oldValue} → ${c.newValue}`}</TableCell>
                <TableCell secondary sx={{ whiteSpace: 'normal' }}>{c.scope}</TableCell>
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

/** Settings: the tabs a person's role may see (A-02); only the Controller and ERP / IT change anything. */
export function SettingsScreen() {
  const { state, period, user } = useClose();
  const [params, setParams] = useSearchParams();
  const { tabs } = settingsTabs(user);
  const raw = params.get('tab');
  const tab: SettingsTab = tabs.find((t) => t === raw) ?? tabs[0] ?? 'notifications';
  const pending = state.changes.filter((c) => c.status === 'Pending' && c.approverId === user.id).length;
  const LABEL: Record<SettingsTab, string> = { organization: 'Organization', rules: 'Accounting rules', data: 'Data & system', history: pending ? `Changes & approvals (${pending})` : 'Changes & approvals', notifications: 'My notifications' };
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro title="Settings" subtitle={tabs.length === 1 ? 'Your notification preferences' : `${state.companyName} · ${scopeLabel(state, period)}`} />
      {tabs.length > 1 && (
        <Tabs value={tab} onChange={(_, v: unknown) => setParams(typeof v === 'string' ? { tab: v } : {})} aria-label="Settings sections">
          {tabs.map((t) => (
            <Tab key={t} value={t} label={LABEL[t]} />
          ))}
        </Tabs>
      )}
      {tab === 'organization' && <Organization />}
      {tab === 'rules' && <SettingsTemplate />}
      {tab === 'data' && <DataSystem />}
      {tab === 'history' && <History />}
      {tab === 'notifications' && <Notifications />}
    </Stack>
  );
}
