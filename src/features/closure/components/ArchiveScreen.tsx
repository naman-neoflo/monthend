import { Alert, Button, Card, CardHeader, Link, MenuItem, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, Typography, useSnackbar } from '@neofloai/atoms';
import { useState } from 'react';

import { dayLabel, formatMonthYear, formatShort, nextMonthEnd } from '@/shared/lib/workday';

import { dueDate } from '../model/calendar';
import { fileStem } from '../model/exports';
import { isController, shortName } from '../model/people';
import { lockReadiness } from '../model/readiness';
import { isDone } from '../model/status';
import type { Period } from '../model/types';
import { auditItemInScope } from '../model/scope';
import { useClosure } from '../state/useClosure';
import { exportArchivedPack, exportAudit, exportClosePack } from './exportFiles';
import { LockDialog } from './LockDialog';
import { Screen } from './Screen';
import { StartNextDialog } from './StartNextDialog';
import { UnlockDialog } from './UnlockDialog';

const ALL = 'all';

function when(at: string): string {
  const [h = 0, m = 0] = at.slice(11, 16).split(':').map(Number);
  return `${formatShort(at.slice(0, 10))}, ${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Screen 6: lock readiness, every close period with its close pack, and the append-only audit log. */
export function ArchiveScreen() {
  const { state, period, user, today, locked, switchPeriod, scoped, views, recs } = useClosure();
  const { success, error } = useSnackbar();
  const [who, setWho] = useState(ALL);
  const [action, setAction] = useState(ALL);
  const [dialog, setDialog] = useState<'lock' | 'unlock' | 'next' | null>(null);
  const r = lockReadiness(state, period);
  const name = formatMonthYear(period.monthEnd);
  const H = state.holidays;
  const userName = (id: string) => (id === 'system' ? 'System' : shortName(state.users, id));
  const taskRefs = new Set(views.map((v) => v.task.ref));
  const accountNums = new Set(recs.map((x) => x.accountNumber));
  const events = state.audit.filter((e) => e.periodId === period.id && (!scoped || e.userId === user?.id || auditItemInScope(e.item, taskRefs, accountNums))).toSorted((a, b) => b.at.localeCompare(a.at));
  const actions = [...new Set(events.map((e) => e.action))].toSorted();
  const people = [...new Set(events.map((e) => e.userId))];
  const shown = events.filter((e) => (who === ALL || e.userId === who) && (action === ALL || e.action === action));
  const periods = state.periods.toSorted((a, b) => b.monthEnd.localeCompare(a.monthEnd));
  const nextExists = state.periods.some((p) => p.monthEnd === nextMonthEnd(period.monthEnd));
  const lockedDay = (p: Period) => {
    if (!p.lockedAt) return '—';
    const d = p.lockedAt.slice(0, 10);
    for (let n = 1; n <= 15; n += 1) if (dueDate(p.monthEnd, n, H) >= d) return dayLabel(n);
    return '—';
  };
  const pack = (p: Period) => {
    exportClosePack(state, p, today)
      .then((file) => success(`${file} downloaded.`))
      .catch(() => error('Could not build the close pack.'));
  };

  return (
    <Screen
      showScope
      eyebrow="Closed periods are read-only · every change is logged"
      title="Archive & audit trail"
      actions={
        <>
          <Button variant="secondary" appearance="outline" onClick={() => success(`${exportAudit(state, shown, fileStem(period))} downloaded.`)}>
            Export audit log
          </Button>
          {locked ? (
            <>
              <Button variant="secondary" appearance="outline" disabled={!isController(user)} onClick={() => setDialog('unlock')}>
                {`Unlock ${name}`}
              </Button>
              {!nextExists && (
                <Button disabled={!isController(user)} onClick={() => setDialog('next')}>
                  {`Start ${formatMonthYear(nextMonthEnd(period.monthEnd))} close`}
                </Button>
              )}
            </>
          ) : (
            <Button disabled={!isController(user)} onClick={() => setDialog('lock')}>
              {`Lock ${name}`}
            </Button>
          )}
        </>
      }
    >
      {!locked && (
        <Alert severity={r.ready ? 'success' : 'info'} title={`${name} can be locked when all ${r.stepsTotal} steps are Complete or N/A, all ${r.accountsTotal} accounts are reconciled and the CFO has signed off (task 6.6).`}>
          {`${r.stepsDone} of ${r.stepsTotal} steps · ${r.accountsDone} of ${r.accountsTotal} accounts · ${r.cfoSigned ? 'CFO signed' : 'CFO not signed'}`}
        </Alert>
      )}

      <Card component="section">
        <CardHeader title="Close periods" />
        <TableContainer>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableCell>Period</TableCell>
                <TableCell>Month-end</TableCell>
                <TableCell>Target (D+5)</TableCell>
                <TableCell>Locked on</TableCell>
                <TableCell>Close days</TableCell>
                <TableCell>Steps</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Close pack</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {periods.map((p) => (
                <TableRow key={p.id} selected={p.id === period.id}>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {p.id === period.id ? (
                      formatMonthYear(p.monthEnd)
                    ) : (
                      <Link component="button" type="button" onClick={() => switchPeriod(p.id)}>
                        {formatMonthYear(p.monthEnd)}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell>{formatShort(p.monthEnd)}</TableCell>
                  <TableCell>{formatShort(dueDate(p.monthEnd, 5, H))}</TableCell>
                  <TableCell>{p.lockedAt ? formatShort(p.lockedAt.slice(0, 10)) : '—'}</TableCell>
                  <TableCell>{lockedDay(p)}</TableCell>
                  <TableCell>{`${p.steps.filter((s) => isDone(s.status)).length} / ${p.steps.length}`}</TableCell>
                  <TableCell>{p.status === 'locked' ? <Tag size="sm" variant="primary" label="Locked" /> : <Tag size="sm" variant={p.status === 'draft' ? 'warning' : 'information'} label={p.status === 'draft' ? 'Draft' : 'Published'} />}</TableCell>
                  <TableCell>
                    {p.status === 'locked' ? (
                      <Link component="button" type="button" onClick={() => pack(p)}>{`Close pack ${fileStem(p)}.zip`}</Link>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        Builds when locked
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {state.archived.map((a) => (
                <TableRow key={a.id}>
                  <TableCell sx={{ fontWeight: 600 }}>{formatMonthYear(a.monthEnd)}</TableCell>
                  <TableCell>{formatShort(a.monthEnd)}</TableCell>
                  <TableCell>{formatShort(a.target)}</TableCell>
                  <TableCell>{formatShort(a.lockedOn)}</TableCell>
                  <TableCell>{a.closeDays}</TableCell>
                  <TableCell>{`${a.steps} / ${a.total}`}</TableCell>
                  <TableCell>
                    <Tag size="sm" variant="primary" label="Locked" />
                  </TableCell>
                  <TableCell>
                    <Link component="button" type="button" onClick={() => success(`${exportArchivedPack(state, a)} downloaded.`)}>
                      {`Close pack ${formatMonthYear(a.monthEnd).slice(0, 3)}-${a.monthEnd.slice(2, 4)}.zip`}
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Card component="section">
        <CardHeader
          title={`Audit log · ${name}`}
          action={
            <Stack direction="row" sx={{ gap: 1.5 }}>
              <Select label="User" value={who} onChange={(e) => setWho(String(e.target.value))} sx={{ minWidth: 160 }}>
                <MenuItem value={ALL}>All users</MenuItem>
                {people.map((id) => (
                  <MenuItem key={id} value={id}>
                    {userName(id)}
                  </MenuItem>
                ))}
              </Select>
              <Select label="Action" value={action} onChange={(e) => setAction(String(e.target.value))} sx={{ minWidth: 180 }}>
                <MenuItem value={ALL}>All actions</MenuItem>
                {actions.map((a) => (
                  <MenuItem key={a} value={a}>
                    {a}
                  </MenuItem>
                ))}
              </Select>
            </Stack>
          }
        />
        <TableContainer>
          <Table size="sm">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>User</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Item</TableCell>
                <TableCell>Change</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((e) => (
                <TableRow key={e.id}>
                  <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>{when(e.at)}</TableCell>
                  <TableCell>{userName(e.userId)}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{e.action}</TableCell>
                  <TableCell sx={{ whiteSpace: 'normal' }}>{e.item}</TableCell>
                  <TableCell sx={{ whiteSpace: 'normal' }}>{e.oldValue ? `${e.oldValue} → ${e.newValue}` : e.newValue}</TableCell>
                </TableRow>
              ))}
              {shown.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Typography variant="body2" color="text.secondary">
                      No events match.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      {dialog === 'lock' && <LockDialog open onClose={() => setDialog(null)} />}
      {dialog === 'unlock' && <UnlockDialog open onClose={() => setDialog(null)} />}
      {dialog === 'next' && <StartNextDialog open onClose={() => setDialog(null)} />}
    </Screen>
  );
}
