import { Alert, Box, Button, Card, CardContent, CardHeader, Divider, Grid, Stack, Tag, Typography, useSnackbar } from '@neofloai/atoms';
import { CheckCircleIcon, DownloadSimpleIcon, LockIcon, WarningCircleIcon } from '@neofloai/atoms/icons';
import { text } from '@neofloai/atoms/tokens';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';
import { downloadBytes } from '@/shared/lib/download';
import { modeColor } from '@/shared/lib/modeColor';

import { confirmErpLock, demoFinish, lockPeriod, reopen, resolveFinding, sendReminder, signoff } from '../model/actions';
import { stamp } from '../model/calendar';
import { gatesPass, kpis, lockGates, nameOf, periodLabel, periodTotals } from '../model/close';
import { evidencePack } from '../model/exports';
import { taskLink } from '../model/access';
import { useClose } from '../state/useClose';
import { ProgressRing } from './ProgressRing';
import { ReasonDialog } from './ReasonDialog';
import { StatTile } from './StatTile';

/**
 * The lock screen: six gates that must all pass, the Controller's then the
 * CFO's sign-off, the lock itself, the ERP lock IT confirms, and the
 * evidence pack. Reopening needs a reason and tells the CFO and auditors.
 */
export function FinalReviewScreen() {
  const { state, period, user, run } = useClose();
  const navigate = useNavigate();
  const { success, error } = useSnackbar();
  const [reopening, setReopening] = useState(false);
  const gates = lockGates(state, period);
  const pass = gatesPass(state, period);
  const t = periodTotals(state, period);
  const k = kpis(state, period);
  const locked = period.status === 'Locked';
  const ctrl = period.signoffs.find((s) => s.role === 'Controller');
  const cfo = period.signoffs.find((s) => s.role === 'CFO');
  const passed = gates.filter((g) => g.passed).length;
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };
  const ok = modeColor(text.success[3]);
  const bad = modeColor(text.orange[3]);

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
        <ProgressRing value={t.total ? (t.done / t.total) * 100 : 0} caption="done" color={locked ? 'success' : 'primary'} />
        <Stack spacing={0.5} sx={{ flex: 1 }}>
          <Typography variant="h3" component="h1">
            {locked ? `${periodLabel(period)} is locked` : pass ? `${periodLabel(period)} is ready to lock` : `${periodLabel(period)} is not ready to lock`}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            {locked ? `Locked by ${nameOf(state, period.lockedBy)} ${period.lockedAt ? stamp(period.lockedAt) : ''}. The checklist, evidence and chat are read-only.` : `${passed} of ${gates.length} checks pass. ${pass ? 'The Controller signs, then the CFO approves, then the Controller locks.' : 'Each open item shows who it waits on.'}`}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Button variant="secondary" appearance="outline" startIcon={<DownloadSimpleIcon />} onClick={() => downloadBytes(`Close-pack-${period.monthEnd.slice(0, 7)}.zip`, evidencePack(state, period), 'application/zip')}>
            Download evidence pack
          </Button>
          {user.role === 'Controller' && !locked && (
            <Button startIcon={<LockIcon />} disabled={!(pass && ctrl && cfo)} onClick={() => act((s, u) => lockPeriod(s, u, period.id), 'Period locked.')}>
              Lock period
            </Button>
          )}
          {user.role === 'Controller' && locked && (
            <Button variant="secondary" appearance="outline" onClick={() => setReopening(true)}>
              Reopen
            </Button>
          )}
        </Stack>
      </Stack>

      {locked && period.erpLock && !period.erpLock.confirmedAt && (
        <Alert severity="info" title="ERP period lock pending" action={user.role === 'ERP / IT' ? <Button size="sm" onClick={() => act((s, u) => confirmErpLock(s, u, period.id), 'ERP lock confirmed.')}>Confirm ERP lock</Button> : undefined}>
          {`The close is locked here. IT (${nameOf(state, 'mtorres')}) closes the period in the ERP and confirms it.`}
        </Alert>
      )}
      {period.erpLock?.confirmedAt && <Alert severity="success">{`ERP period closed by ${nameOf(state, period.erpLock.confirmedBy)} ${stamp(period.erpLock.confirmedAt)}.`}</Alert>}
      {period.reopenings.map((r) => (
        <Alert key={r.at} severity="warning" title={`Reopened ${stamp(r.at)} by ${nameOf(state, r.by)}`}>
          {`${r.reason}${r.relockedAt ? ` · relocked ${stamp(r.relockedAt)}` : ''}`}
        </Alert>
      ))}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card>
            <CardHeader title="Before you lock" subheader="Every check comes from the records; none can be ticked by hand." />
            <CardContent>
              <Stack spacing={2} divider={<Divider />}>
                {gates.map((g) => {
                  const remind = g.blockers.flatMap((b) => (b.taskId ? [b.taskId] : []));
                  return (
                    <Stack key={g.id} spacing={1}>
                      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                        <Box sx={{ color: g.passed ? ok : bad, display: 'flex' }}>{g.passed ? <CheckCircleIcon size={22} weight="fill" /> : <WarningCircleIcon size={22} weight="fill" />}</Box>
                        <Typography variant="body1" sx={{ flex: 1, fontWeight: 600 }}>
                          {g.label}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {g.detail}
                        </Typography>
                      </Stack>
                      {!g.passed && g.blockers.length > 0 && (
                        <Stack spacing={0.5} sx={{ pl: 4.5 }}>
                          {g.blockers.slice(0, 5).map((b) => (
                            <Stack key={b.text} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                                {`${b.text}${b.ownerId ? ` · waits on ${nameOf(state, b.ownerId)}` : ''}`}
                              </Typography>
                              {b.taskId && (
                                <Button size="sm" variant="secondary" appearance="text" onClick={() => void navigate(taskLink(b.taskId ?? ''))}>
                                  Open
                                </Button>
                              )}
                              {g.id === 'findings' && user.role === 'Controller' && (
                                <Button size="sm" variant="secondary" appearance="text" onClick={() => {
                                  const f = state.findings.find((x) => x.text === b.text);
                                  if (f) act((s, u) => resolveFinding(s, u, f.id), 'Finding resolved.');
                                }}>
                                  Mark resolved
                                </Button>
                              )}
                              {g.id === 'inbox' && (
                                <Button size="sm" variant="secondary" appearance="text" onClick={() => void navigate(paths.dataInbox)}>
                                  Open inbox
                                </Button>
                              )}
                              {g.id === 'suggestions' && (
                                <Button size="sm" variant="secondary" appearance="text" onClick={() => void navigate(paths.suggestions)}>
                                  Decide
                                </Button>
                              )}
                            </Stack>
                          ))}
                          {g.blockers.length > 5 && <Typography variant="caption" color="text.secondary">{`and ${g.blockers.length - 5} more`}</Typography>}
                          {remind.length > 0 && !locked && (user.role === 'Controller' || user.role === 'Senior accountant') && (
                            <Box>
                              <Button size="sm" variant="secondary" appearance="outline" onClick={() => act((s, u) => sendReminder(s, u, remind), 'Reminders sent.')}>
                                {`Send reminder (${new Set(g.blockers.map((b) => b.ownerId)).size} people)`}
                              </Button>
                            </Box>
                          )}
                        </Stack>
                      )}
                    </Stack>
                  );
                })}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={2}>
            {(['Controller', 'CFO'] as const).map((role) => {
              const s = role === 'Controller' ? ctrl : cfo;
              const who = state.users.find((u) => u.role === role);
              const canSign = user.role === role && !s && !locked && pass && (role === 'Controller' || ctrl !== undefined);
              return (
                <Card key={role}>
                  <CardHeader title={`${role} sign-off`} subheader={who?.name} action={s ? <Tag size="sm" variant="success" label="Signed" /> : <Tag size="sm" variant="secondary" label="Waiting" />} />
                  <CardContent>
                    <Typography variant="body2" color="text.secondary">
                      {s ? `Signed ${stamp(s.at)}.` : role === 'CFO' && !ctrl ? 'After the Controller signs.' : pass ? 'Ready to sign.' : 'Available once every check passes.'}
                    </Typography>
                    {canSign && (
                      <Button sx={{ mt: 1.5 }} onClick={() => act((st, u) => signoff(st, u, period.id), `${role} sign-off recorded.`)}>
                        {role === 'CFO' ? 'Approve the close' : 'Sign off'}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            <Card>
              <CardHeader title="After you lock" />
              <CardContent>
                <Stack component="ul" spacing={0.75} sx={{ pl: 2.5, m: 0 }}>
                  {['The checklist, evidence, chat and statements become read-only.', 'IT closes the period in the ERP and confirms it here.', 'Statements turn from Preliminary to Final.', 'The evidence pack is ready for auditors.', 'Reopening needs a reason; the CFO and Internal Audit are told.'].map((x) => (
                    <Typography key={x} component="li" variant="body2">
                      {x}
                    </Typography>
                  ))}
                </Stack>
              </CardContent>
            </Card>
            {user.role === 'Controller' && !locked && (
              <Card>
                <CardHeader title="Demo shortcut" subheader="Prototype only" />
                <CardContent>
                  <Typography variant="body2" color="text.secondary">
                    Completes and approves every open point, runs the BD+4 refresh and maps held files, so the sign-off and lock can be shown end to end.
                  </Typography>
                  <Button sx={{ mt: 1.5 }} variant="secondary" appearance="outline" onClick={() => act((s, u) => demoFinish(s, u, period.id), 'Every task finished for the demo.')}>
                    Finish the close for the demo
                  </Button>
                </CardContent>
              </Card>
            )}
          </Stack>
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Close day" value={k.closeDay} hint="target BD+5" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="On time" value={`${k.onTime}%`} hint={`${k.lateTasks} accounts approved late`} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Post-close adjustments" value={k.postCloseAdjustments} hint="post-close adjustments" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Suggestions" value={`${k.suggestionsAccepted} of ${k.suggestions}`} hint="suggestions accepted" />
        </Grid>
      </Grid>

      <ReasonDialog
        open={reopening}
        title={`Reopen ${periodLabel(period)}`}
        help="The period unlocks for corrections. The CFO and Internal Audit are told, and the reopening stays in the audit trail."
        label="Reason for reopening"
        confirm="Reopen period"
        onClose={() => setReopening(false)}
        onConfirm={(reason) => act((s, u) => reopen(s, u, period.id, reason), 'Period reopened.')}
      />
    </Stack>
  );
}
