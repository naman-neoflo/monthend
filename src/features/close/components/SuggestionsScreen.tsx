import { Alert, Button, Card, CardActions, CardContent, CardHeader, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, Select, Stack, Tag, TextField, ToggleButton, ToggleButtonGroup, Typography, useSnackbar } from '@neofloai/atoms';
import { SparkleIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { decideSuggestion, release } from '../model/actions';
import { bdLabel, stamp } from '../model/calendar';
import { accountOf, mainReleased, managedTeams, nameOf, periodLabel, teamName } from '../model/close';
import type { Suggestion } from '../model/types';
import { useClose } from '../state/useClose';
import { money } from './display';
import { PageIntro } from './PageIntro';
import { ReasonDialog } from './ReasonDialog';
import { StatTile } from './StatTile';

const DECISION_TAG = { Pending: 'warning', Accepted: 'success', Edited: 'information', Rejected: 'secondary' } as const;

function EditDialog({ sug, onClose }: { sug: Suggestion; onClose: () => void }) {
  const { state, run } = useClose();
  const { success, error } = useSnackbar();
  const [title, setTitle] = useState(sug.title);
  const [points, setPoints] = useState(sug.points.join('\n'));
  const [makerId, setMakerId] = useState(sug.makerId);
  const [dueBd, setDueBd] = useState(String(sug.dueBd));
  const team = state.users.filter((u) => u.inClose && u.teams.includes(sug.team));
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{`Edit and accept · ${sug.account}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <TextField label="Task" value={title} onChange={(e) => setTitle(e.target.value)} />
          <TextField label="Checklist points, one per line" value={points} onChange={(e) => setPoints(e.target.value)} multiline minRows={3} />
          <Select label="Maker" value={makerId} onChange={(e) => setMakerId(String(e.target.value))}>
            {team.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </Select>
          <Select label="Due" value={dueBd} onChange={(e) => setDueBd(String(e.target.value))}>
            {[1, 2, 3, 4, 5].map((d) => (
              <MenuItem key={d} value={String(d)}>
                {bdLabel(d)}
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
            const r = run((s, u) => decideSuggestion(s, u, sug.periodId, sug.id, 'Edited', undefined, { title, points: points.split('\n').map((x) => x.trim()).filter(Boolean), makerId, dueBd: Number(dueBd) }));
            if (r.ok) {
              success(r.info ?? 'Accepted with your edits.');
              onClose();
            } else error(r.error);
          }}
        >
          Accept with edits
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * Suggested checklist points from the TB checks. Each shows the rule, the
 * numbers behind it and why it was proposed; nothing is assigned until the
 * team's manager accepts it, and the Controller then releases.
 */
export function SuggestionsScreen() {
  const { state, period, user, run } = useClose();
  const { success, error } = useSnackbar();
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [rejecting, setRejecting] = useState<Suggestion | null>(null);
  const [editing, setEditing] = useState<Suggestion | null>(null);
  const teams = managedTeams(state, user.id);
  const isController = user.role === 'Controller';
  const canDecide = (s: Suggestion) => s.decision === 'Pending' && (isController || teams.includes(s.team));
  const list = period.suggestions.filter((s) => (filter === 'all' || s.decision === 'Pending') && (isController || user.role === 'CFO' || user.role === 'Internal audit' || teams.includes(s.team)));
  const pending = period.suggestions.filter((s) => s.decision === 'Pending').length;
  const accepted = period.suggestions.filter((s) => s.decision === 'Accepted' || s.decision === 'Edited');
  const rejected = period.suggestions.filter((s) => s.decision === 'Rejected').length;
  const act = (f: Parameters<typeof run>[0], ok: string) => {
    const r = run(f);
    if (r.ok) success(r.info ?? ok);
    else error(r.error);
    return r.ok;
  };

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title="Suggested checklist points"
        subtitle={`${periodLabel(period)} · from the checks on the trial balance. The system suggests; managers decide.`}
        actions={
          isController && !mainReleased(period) && period.tasks.length > 0 ? (
            <Button onClick={() => act((s, u) => release(s, u, period.id, 'main'), 'Checklist released.')}>Release checklist</Button>
          ) : undefined
        }
      />
      {period.fallback && <Alert severity="warning" title="Suggestions unavailable this month">The AI service timed out, so the standard template was issued without suggestions. Rules can be re-run from Runs.</Alert>}
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Suggested" value={period.suggestions.length} hint={`${period.suggestions.reduce((n, s) => n + s.points.length, 0)} points`} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Waiting for a decision" value={pending} tone={pending ? 'warning' : 'default'} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Accepted" value={accepted.length} tone="success" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatTile label="Rejected" value={rejected} />
        </Grid>
      </Grid>
      <ToggleButtonGroup appearance="segmented" exclusive value={filter} onChange={(_, v: unknown) => (v === 'pending' || v === 'all' ? setFilter(v) : undefined)} aria-label="Which suggestions">
        <ToggleButton value="pending">{`Waiting (${pending})`}</ToggleButton>
        <ToggleButton value="all">{`All (${period.suggestions.length})`}</ToggleButton>
      </ToggleButtonGroup>
      {list.length === 0 && <Alert severity="info">{filter === 'pending' ? 'No suggestions wait for you.' : 'No suggestions this month.'}</Alert>}
      <Grid container spacing={2}>
        {list.map((s) => {
          const acc = accountOf(state, s.account);
          return (
            <Grid key={s.id} size={{ xs: 12, lg: 6 }}>
              <Card component="article" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <CardHeader
                  title={`${s.account} ${acc?.name ?? ''}`}
                  subheader={`${teamName(state, s.team)} · ${state.rules.find((r) => r.id === s.rule)?.name ?? s.rule} · ${s.by}`}
                  action={<Tag size="sm" variant={DECISION_TAG[s.decision]} label={s.decision} />}
                />
                <CardContent sx={{ flex: 1 }}>
                  <Stack spacing={1.5}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Tag size="sm" variant="purple" icon={<SparkleIcon />} label="Suggested" />
                      <Typography variant="h6">{s.title}</Typography>
                    </Stack>
                    <Typography variant="body2">{`${s.comparison}${s.amount ? ` · ${money(s.amount)}` : ''}`}</Typography>
                    <Typography variant="body2" color="text.secondary">{`Why: ${s.reason}`}</Typography>
                    <Stack component="ol" spacing={0.5} sx={{ pl: 2.5, m: 0 }}>
                      {s.points.map((p) => (
                        <Typography key={p} component="li" variant="body2">
                          {p}
                        </Typography>
                      ))}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {`Maker ${nameOf(state, s.makerId)} · checker ${nameOf(state, s.checkerId)} · due ${bdLabel(s.dueBd)} · TB v${s.tbVersion}`}
                      {s.decidedBy ? ` · ${s.decision} by ${nameOf(state, s.decidedBy)}${s.decidedAt ? ` ${stamp(s.decidedAt)}` : ''}${s.decisionReason ? ` (“${s.decisionReason}”)` : ''}` : ''}
                    </Typography>
                  </Stack>
                </CardContent>
                {canDecide(s) && (
                  <CardActions>
                    <Button size="sm" variant="secondary" appearance="outline" onClick={() => setRejecting(s)}>
                      Reject
                    </Button>
                    <Button size="sm" variant="secondary" appearance="outline" onClick={() => setEditing(s)}>
                      Edit
                    </Button>
                    <Button size="sm" onClick={() => act((st, u) => decideSuggestion(st, u, period.id, s.id, 'Accepted'), `Accepted. ${nameOf(state, s.makerId)} gets it on release.`)}>
                      Accept
                    </Button>
                  </CardActions>
                )}
              </Card>
            </Grid>
          );
        })}
      </Grid>
      {editing && <EditDialog sug={editing} onClose={() => setEditing(null)} />}
      <ReasonDialog
        open={rejecting !== null}
        title="Reject suggestion"
        help="A reason is required. It is kept with the suggestion and in the audit trail, and helps tune the rules."
        label="Why is this not needed?"
        confirm="Reject"
        onClose={() => setRejecting(null)}
        onConfirm={(reason) => (rejecting ? act((s, u) => decideSuggestion(s, u, period.id, rejecting.id, 'Rejected', reason), 'Suggestion rejected.') : false)}
      />
    </Stack>
  );
}
