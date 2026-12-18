import { Alert, Button, Card, CardHeader, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Select, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { PlusIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { canManageUsers, isCheckerRole } from '../model/access';
import { addDays, dateOf } from '../model/calendar';
import { currentPeriod, liveTasks, nameOf } from '../model/close';
import type { Role, TeamId, User } from '../model/types';
import { activeTeams, addUser, approveUser, deactivateUser, openWork, ROLE_OPTIONS, updateUser } from '../model/users';
import type { UserInput } from '../model/users';
import { useClose } from '../state/useClose';

const PREPARES: ReadonlySet<Role> = new Set<Role>(['Staff accountant', 'Senior accountant', 'FP&A']);

function emptyInput(today: string): UserInput {
  return { name: '', email: '', title: '', role: 'Staff accountant', teams: [], backupId: '', startDate: today, endDate: '', mfa: false };
}

function fromUser(u: User, today: string): UserInput {
  return { name: u.name, email: u.email, title: u.title, role: u.role, teams: u.teams, backupId: u.backupId ?? '', startDate: u.startDate ?? today, endDate: u.endDate ?? '', mfa: u.mfa ?? false };
}

const isRole = (v: string): v is Role => ROLE_OPTIONS.some((o) => o.role === v);

/** Add user and Edit user (C-02, C-03): the same form, the same rules. */
function UserDialog({ editing, onClose }: { editing: User | null; onClose: () => void }) {
  const { state, run } = useClose();
  const { success } = useSnackbar();
  const today = dateOf(state.now);
  const [f, setF] = useState<UserInput>(editing ? fromUser(editing, today) : emptyInput(today));
  const [err, setErr] = useState('');
  const prepares = PREPARES.has(f.role);
  const external = f.role === 'External';
  const teams = state.teams.filter((t) => activeTeams(state).includes(t.id));
  const backups = state.users.filter((u) => u.active && !u.pending && u.id !== editing?.id && (f.role === 'Senior accountant' ? isCheckerRole(u) : prepares ? u.teams.some((t) => f.teams.includes(t)) : u.role !== 'External'));
  const set = (patch: Partial<UserInput>) => setF((x) => Object.assign({}, x, patch));
  const save = () => {
    const r = run((s, uid) => (editing ? updateUser(s, uid, editing.id, f) : addUser(s, uid, f)));
    if (!r.ok) {
      setErr(r.error);
      return;
    }
    success(r.info ?? 'Saved.');
    onClose();
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add user'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Name" value={f.name} onChange={(e) => set({ name: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Email" value={f.email} onChange={(e) => set({ email: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Job title" value={f.title} onChange={(e) => set({ title: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Select
                label="Role"
                value={f.role}
                onChange={(e) => {
                  const v = String(e.target.value);
                  if (isRole(v)) set({ role: v, mfa: v === 'External' || v === 'Internal audit' || f.mfa, endDate: v === 'External' ? addDays(f.startDate, 30) : f.endDate });
                }}
                fullWidth
              >
                {ROLE_OPTIONS.map((o) => (
                  <MenuItem key={o.role} value={o.role}>
                    {o.label}
                  </MenuItem>
                ))}
              </Select>
            </Grid>
          </Grid>
          {prepares && (
            <Stack spacing={0.5}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Teams
              </Typography>
              <Grid container>
                {teams.map((t) => (
                  <Grid key={t.id} size={{ xs: 6, sm: 4 }}>
                    <Checkbox label={t.name} checked={f.teams.includes(t.id)} onChange={(e) => set({ teams: e.target.checked ? [...f.teams, t.id] : f.teams.filter((x: TeamId) => x !== t.id) })} />
                  </Grid>
                ))}
              </Grid>
            </Stack>
          )}
          <Select label={f.role === 'Senior accountant' ? 'Backup (another checker)' : prepares ? 'Backup (same team)' : 'Backup'} value={f.backupId ?? ''} onChange={(e) => set({ backupId: String(e.target.value) })} fullWidth>
            <MenuItem value="">{prepares ? 'Pick a backup' : 'No backup'}</MenuItem>
            {backups.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {`${u.name} · ${u.title}`}
              </MenuItem>
            ))}
          </Select>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Start date" type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label={external ? 'End date (required, at most 90 days)' : 'End date (optional)'} type="date" value={f.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value })} fullWidth />
            </Grid>
          </Grid>
          <Switch label={external ? 'MFA required (always on for external users)' : 'MFA required'} checked={f.mfa || external} disabled={external} onChange={(e) => set({ mfa: e.target.checked })} />
          <Typography variant="body2" color="text.secondary">
            {external
              ? 'External users see only what is shared with them on the External sharing page, need the Controller’s approval, and lose access on the end date.'
              : f.role === 'ERP / IT'
                ? 'ERP / IT users get system screens only (Data inbox, Runs, Audit logs, users and connections) and no prepare or approve rights.'
                : 'An invitation email goes out when you save. Maker and checker are never the same person on one account.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save}>{editing ? 'Save' : 'Add and invite'}</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Deactivate (never delete): pick who takes over each open head and review first. */
function DeactivateDialog({ target, onClose }: { target: User; onClose: () => void }) {
  const { state, run } = useClose();
  const { success } = useSnackbar();
  const work = openWork(state, target.id);
  const makers = state.users.filter((u) => u.active && !u.pending && u.id !== target.id && PREPARES.has(u.role));
  const checkers = state.users.filter((u) => u.active && u.id !== target.id && isCheckerRole(u));
  const [map, setMap] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    const backup = target.backupId ?? '';
    for (const t of work.maker) m[`m:${t.id}`] = backup && backup !== t.checkerId ? backup : '';
    for (const t of work.checker) m[`c:${t.id}`] = backup && backup !== t.makerId && isCheckerRole(state.users.find((u) => u.id === backup)) ? backup : '';
    return m;
  });
  const [err, setErr] = useState('');
  const rows = [...work.maker.map((t) => ({ key: `m:${t.id}`, task: t, as: 'Prepares', options: makers.filter((u) => u.id !== t.checkerId) })), ...work.checker.map((t) => ({ key: `c:${t.id}`, task: t, as: 'Reviews', options: checkers.filter((u) => u.id !== t.makerId) }))];
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{`Deactivate ${target.name}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Typography variant="body2">{rows.length ? `${target.name} holds ${work.maker.length} open heads and ${work.checker.length} reviews. Pick who takes over each one. Their history stays in the audit log.` : `${target.name} holds no open work. Their history stays in the audit log; the account can be reactivated by editing later.`}</Typography>
          {rows.map((r) => (
            <Stack key={r.key} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
              <Typography variant="body2" sx={{ flex: 1 }}>{`${r.as}: ${r.task.account} ${r.task.title}`}</Typography>
              <Select label="Takes over" value={map[r.key] ?? ''} onChange={(e) => setMap((m) => Object.assign({}, m, { [r.key]: String(e.target.value) }))} sx={{ minWidth: 240 }}>
                <MenuItem value="">Pick a person</MenuItem>
                {r.options.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.name}
                  </MenuItem>
                ))}
              </Select>
            </Stack>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="error"
          onClick={() => {
            const r = run((s, uid) => deactivateUser(s, uid, target.id, map));
            if (!r.ok) {
              setErr(r.error);
              return;
            }
            success(r.info ?? 'Deactivated.');
            onClose();
          }}
        >
          Deactivate
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function statusOf(u: User, today: string): { label: string; variant: 'success' | 'warning' | 'secondary' | 'error' } {
  if (!u.active) return { label: 'Inactive', variant: 'secondary' };
  if (u.pending) return { label: 'Awaiting approval', variant: 'warning' };
  if (u.endDate && u.endDate < today) return { label: 'Expired', variant: 'error' };
  return { label: 'Active', variant: 'success' };
}

/** Settings > Organization > Users and roles. */
export function SettingsPeople() {
  const { state, user, run } = useClose();
  const { success, error } = useSnackbar();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [leaving, setLeaving] = useState<User | null>(null);
  const today = dateOf(state.now);
  const manage = canManageUsers(user);
  const tasks = liveTasks(currentPeriod(state));
  const withPoints = new Set(tasks.map((t) => t.makerId));
  const active = state.users.filter((u) => u.active && !u.pending);
  const inClose = active.filter((u) => u.role !== 'External' && u.role !== 'ERP / IT');
  const without = inClose.filter((u) => !withPoints.has(u.id)).length;
  const rows = state.users.toSorted((a, b) => Number(b.active) - Number(a.active));
  return (
    <Card>
      <CardHeader
        title="Users and roles"
        subheader={`${active.length} active · ${withPoints.size} with checklist points · ${without} without points (leadership, checkers, audit) · SSO with MFA in production; the profile switcher stands in for it here`}
        action={
          manage && (
            <Button size="sm" startIcon={<PlusIcon />} onClick={() => setAdding(true)}>
              Add user
            </Button>
          )
        }
      />
      <TableContainer>
        <Table size="sm" aria-label="Users">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Teams</TableCell>
              <TableCell>Backup</TableCell>
              <TableCell>Access</TableCell>
              {manage && <TableCell align="right">Actions</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((u) => {
              const st = statusOf(u, today);
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <Typography variant="body2">{u.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {u.title}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Tag size="sm" variant={u.role === 'External' ? 'warning' : u.role === 'Controller' || u.role === 'CFO' ? 'primary' : 'secondary'} label={u.role} />
                  </TableCell>
                  <TableCell secondary sx={{ whiteSpace: 'normal' }}>
                    {u.teams.map((t) => state.teams.find((x) => x.id === t)?.name ?? t).join(', ') || '—'}
                  </TableCell>
                  <TableCell secondary>{u.backupId ? nameOf(state, u.backupId) : '—'}</TableCell>
                  <TableCell>
                    <Stack spacing={0.25}>
                      <Tag size="sm" variant={st.variant} label={st.label} />
                      {u.endDate && (
                        <Typography variant="caption" color="text.secondary">
                          {`until ${u.endDate}`}
                        </Typography>
                      )}
                    </Stack>
                  </TableCell>
                  {manage && (
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                        {u.pending && user.role === 'Controller' && (
                          <Button
                            size="sm"
                            onClick={() => {
                              const r = run((s, uid) => approveUser(s, uid, u.id));
                              if (r.ok) success(r.info ?? 'Approved.');
                              else error(r.error);
                            }}
                          >
                            Approve
                          </Button>
                        )}
                        {u.active && (
                          <Button size="sm" variant="secondary" appearance="text" onClick={() => setEditing(u)}>
                            Edit
                          </Button>
                        )}
                        {u.active && u.id !== user.id && (
                          <Button size="sm" variant="secondary" appearance="text" onClick={() => setLeaving(u)}>
                            Deactivate
                          </Button>
                        )}
                      </Stack>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {adding && <UserDialog editing={null} onClose={() => setAdding(false)} />}
      {editing && <UserDialog editing={editing} onClose={() => setEditing(null)} />}
      {leaving && <DeactivateDialog target={leaving} onClose={() => setLeaving(null)} />}
    </Card>
  );
}
