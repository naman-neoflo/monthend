import { Button, Card, CardActions, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Select, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { useState } from 'react';

import { requestChange, thresholdChange, toggleRule } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { nameOf } from '../model/close';
import type { TeamId, TemplateTask, Thresholds } from '../model/types';
import { useClose } from '../state/useClose';

const THRESHOLD_LABELS: { key: keyof Thresholds; label: string; unit: string }[] = [
  { key: 'fluxAmount', label: 'Flux: movement above', unit: '$' },
  { key: 'fluxPercent', label: 'Flux: and more than', unit: '%' },
  { key: 'manualJe', label: 'Manual journal review above', unit: '$' },
  { key: 'agedDays', label: 'Aged items older than', unit: 'days' },
  { key: 'contractReview', label: 'Revenue contracts reviewed above', unit: '$' },
  { key: 'staleMonths', label: 'Balance unchanged for', unit: 'months' },
  { key: 'escalateControllerDays', label: 'Escalate to Controller after', unit: 'BD late' },
  { key: 'escalateCfoDays', label: 'Escalate to CFO after', unit: 'BD late' },
];

function EditTemplateDialog({ task, onClose }: { task: TemplateTask; onClose: () => void }) {
  const { state, run } = useClose();
  const { success, error } = useSnackbar();
  const [title, setTitle] = useState(task.title);
  const [dueBd, setDueBd] = useState(String(task.dueBd));
  const [makerId, setMakerId] = useState(task.makerId);
  const [checkerId, setCheckerId] = useState(task.checkerId);
  const people = state.users.filter((u) => u.inClose);
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{`Edit ${task.id}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Template changes apply from next month and need approval (the Controller's, or the CFO's when the Controller asks).
          </Typography>
          <TextField label="Task" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select label="Due" value={dueBd} onChange={(e) => setDueBd(String(e.target.value))}>
            {[-3, -2, -1, 0, 1, 2, 3, 4, 5].map((d) => (
              <MenuItem key={d} value={String(d)}>
                {bdLabel(d)}
              </MenuItem>
            ))}
          </Select>
          <Select label="Maker" value={makerId} onChange={(e) => setMakerId(String(e.target.value))}>
            {people.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </Select>
          <Select label="Checker" value={checkerId} onChange={(e) => setCheckerId(String(e.target.value))}>
            {people.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </Select>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="secondary" appearance="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (makerId === checkerId) {
              error('Segregation of duties: maker and checker must differ.');
              return;
            }
            const parts = [title !== task.title && `title "${title}"`, Number(dueBd) !== task.dueBd && `due ${bdLabel(Number(dueBd))}`, makerId !== task.makerId && `maker ${nameOf(state, makerId)}`, checkerId !== task.checkerId && `checker ${nameOf(state, checkerId)}`].filter((x): x is string => typeof x === 'string');
            if (!parts.length) {
              onClose();
              return;
            }
            const r = run((s, u) => requestChange(s, u, { object: `Template ${task.id}`, change: `Edit ${task.title}`, oldValue: `${task.title}, ${bdLabel(task.dueBd)}, ${nameOf(state, task.makerId)} / ${nameOf(state, task.checkerId)}`, newValue: parts.join(', '), scope: 'Template going forward', apply: { kind: 'template-edit', templateId: task.id, patch: { title, dueBd: Number(dueBd), makerId, checkerId } } }));
            if (r.ok) {
              success(r.info ?? 'Sent for approval.');
              onClose();
            } else error(r.error);
          }}
        >
          Request change
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Accounting rules tab: the template, thresholds, rules and a new standard point. */
export function SettingsTemplate() {
  const { state, user, run } = useClose();
  const { success, error } = useSnackbar();
  const [team, setTeam] = useState<TeamId>('gl');
  const [editing, setEditing] = useState<TemplateTask | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [np, setNp] = useState({ team: 'gl' as TeamId, account: '', title: '', point: '', dueBd: '3', keyControl: false, nextMonth: true });
  const tasks = state.template.filter((t) => t.active);
  const points = tasks.reduce((n, t) => n + t.points.length, 0);
  const canChange = ['Controller', 'CFO', 'Senior accountant', 'ERP / IT'].includes(user.role);
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };
  const teamTasks = tasks.filter((t) => t.team === team);

  return (
    <Stack spacing={3}>
      <Card>
        <CardHeader title="Checklist template" subheader={`Version ${state.templateVersion.version} · approved by ${nameOf(state, state.templateVersion.approvedBy)} ${stamp(state.templateVersion.approvedAt)} · ${tasks.length} tasks · ${points} standard points`} />
        <CardContent>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              {state.teams.map((t) => {
                const n = tasks.filter((x) => x.team === t.id).reduce((a, x) => a + x.points.length, 0);
                return (
                  <Button key={t.id} size="sm" variant={t.id === team ? 'primary' : 'secondary'} appearance={t.id === team ? 'contained' : 'outline'} onClick={() => setTeam(t.id)}>
                    {`${t.name} · ${n}`}
                  </Button>
                );
              })}
            </Stack>
            <TableContainer>
              <Table size="sm" aria-label="Template tasks">
                <TableHead>
                  <TableRow>
                    <TableCell>Id</TableCell>
                    <TableCell>Task</TableCell>
                    <TableCell>Account</TableCell>
                    <TableCell>Points</TableCell>
                    <TableCell>Due</TableCell>
                    <TableCell>Maker / checker</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {teamTasks.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell secondary>{t.id}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Typography variant="body2">{t.title}</Typography>
                          {t.keyControl && <Tag size="sm" variant="orange" label="Key control" />}
                          {t.applicability !== 'all' && <Tag size="sm" variant="secondary" label={t.applicability === 'public' ? 'Public only' : 'If applicable'} />}
                        </Stack>
                      </TableCell>
                      <TableCell secondary>{t.account}</TableCell>
                      <TableCell>{t.points.length}</TableCell>
                      <TableCell>{bdLabel(t.dueBd)}</TableCell>
                      <TableCell secondary>{`${nameOf(state, t.makerId)} / ${nameOf(state, t.checkerId)}`}</TableCell>
                      <TableCell>
                        {canChange && (
                          <Stack direction="row" spacing={0.5}>
                            <Button size="sm" variant="secondary" appearance="text" onClick={() => setEditing(t)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="secondary" appearance="text" onClick={() => act((s, u) => requestChange(s, u, { object: `Template ${t.id}`, change: `Remove ${t.title}`, oldValue: 'Active', newValue: 'Removed', scope: 'Template going forward', apply: { kind: 'template-remove', templateId: t.id } }), 'Sent for approval.')}>
                              Remove
                            </Button>
                          </Stack>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        </CardContent>
      </Card>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Thresholds" subheader="Changes need approval and apply to the next TB check." />
            <CardContent>
              <Stack spacing={1.5}>
                {THRESHOLD_LABELS.map((t) => {
                  const cur = state.thresholds[t.key];
                  const v = values[t.key] ?? String(cur);
                  return (
                    <Stack key={t.key} direction="row" spacing={1} sx={{ alignItems: 'flex-end' }}>
                      <TextField label={`${t.label} (${t.unit})`} value={v} onChange={(e) => setValues((x) => ({ ...x, [t.key]: e.target.value }))} fullWidth disabled={!canChange} />
                      {canChange && Number(v) !== cur && (
                        <Button
                          onClick={() => {
                            const n = Number(v);
                            if (!Number.isFinite(n) || n <= 0) {
                              error('Enter a positive number.');
                              return;
                            }
                            if (act((s, u) => thresholdChange(s, u, t.key, n, t.label), 'Sent for approval.')) setValues((x) => ({ ...x, [t.key]: String(cur) }));
                          }}
                        >
                          Request
                        </Button>
                      )}
                    </Stack>
                  );
                })}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Add a standard checklist point" subheader="Added to the template for every future month after approval." />
            <CardContent>
              <Stack spacing={1.5}>
                <Grid container spacing={1.5}>
                  <Grid size={6}>
                    <Select label="Team" value={np.team} onChange={(e) => setNp((x) => ({ ...x, team: state.teams.find((t) => t.id === e.target.value)?.id ?? x.team }))} fullWidth>
                      {state.teams.map((t) => (
                        <MenuItem key={t.id} value={t.id}>
                          {t.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </Grid>
                  <Grid size={6}>
                    <Select label="Account" value={np.account} onChange={(e) => setNp((x) => ({ ...x, account: String(e.target.value) }))} fullWidth>
                      {state.accounts
                        .filter((a) => a.team === np.team && a.kind !== 'Memo')
                        .map((a) => (
                          <MenuItem key={a.code} value={a.code}>{`${a.code} ${a.name}`}</MenuItem>
                        ))}
                    </Select>
                  </Grid>
                </Grid>
                <TextField label="Task" value={np.title} onChange={(e) => setNp((x) => ({ ...x, title: e.target.value }))} />
                <TextField label="Checklist point" value={np.point} onChange={(e) => setNp((x) => ({ ...x, point: e.target.value }))} multiline minRows={2} />
                <Select label="Due" value={np.dueBd} onChange={(e) => setNp((x) => ({ ...x, dueBd: String(e.target.value) }))}>
                  {[1, 2, 3, 4, 5].map((d) => (
                    <MenuItem key={d} value={String(d)}>
                      {bdLabel(d)}
                    </MenuItem>
                  ))}
                </Select>
                <Switch label="Key control" checked={np.keyControl} onChange={(e) => setNp((x) => ({ ...x, keyControl: e.target.checked }))} />
                <Switch label="Applies from next month" checked={np.nextMonth} onChange={(e) => setNp((x) => ({ ...x, nextMonth: e.target.checked }))} />
              </Stack>
            </CardContent>
            <CardActions>
              <Button
                disabled={!canChange}
                onClick={() => {
                  const acc = state.accounts.find((a) => a.code === np.account);
                  if (!acc || !np.title.trim() || !np.point.trim()) {
                    error('Choose an account and enter the task and the point.');
                    return;
                  }
                  const id = `${np.team.toUpperCase()}-${String(state.template.filter((t) => t.team === np.team).length + 1).padStart(2, '0')}`;
                  const task: TemplateTask = { id, team: np.team, area: acc.area, title: np.title.trim(), description: np.point.trim(), dueBd: Number(np.dueBd), evidence: 'Supporting schedule', keyControl: np.keyControl, keyEstimate: false, applicability: 'all', account: acc.code, points: [np.point.trim()], makerId: acc.makerId, checkerId: acc.checkerId, version: state.templateVersion.version + 1, active: true };
                  if (act((s, u) => requestChange(s, u, { object: `Template ${id}`, change: `Add ${task.title}`, oldValue: '—', newValue: `${task.title} (${acc.code}, ${bdLabel(task.dueBd)})`, scope: np.nextMonth ? 'Template going forward' : 'This month only', apply: { kind: 'template-add', task } }), 'Sent for approval.')) setNp((x) => ({ ...x, title: '', point: '' }));
                }}
              >
                Request approval
              </Button>
            </CardActions>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader title="Checks on the trial balance" subheader="Rules that propose checklist points. Switching one off is logged." />
        <CardContent>
          <Grid container spacing={1.5}>
            {state.rules.map((r) => (
              <Grid key={r.id} size={{ xs: 12, md: 6 }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                  <Switch aria-label={r.name} checked={r.enabled} disabled={user.role !== 'Controller'} onChange={() => act((s, u) => toggleRule(s, u, r.id), r.enabled ? 'Rule switched off.' : 'Rule switched on.')} />
                  <Stack>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {r.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{`${r.proposes} · ${r.team}`}</Typography>
                  </Stack>
                </Stack>
              </Grid>
            ))}
          </Grid>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Not applicable: a maker can mark any point NA with a reason; the checker approves it before it counts as done. Key-control tasks cannot be removed from the template.
          </Typography>
        </CardContent>
      </Card>
      {editing && <EditTemplateDialog task={editing} onClose={() => setEditing(null)} />}
    </Stack>
  );
}
