import { Avatar, Box, Button, Card, CardContent, Grid, LinearProgress, Link, Stack, Tag, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { CheckIcon, ClockIcon, PaperPlaneRightIcon, SparkleIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';

import { paths, pathTo } from '@/shared/config/paths';

import { reassign, sendReminder } from '../model/actions';
import { bdLabel, timeOf } from '../model/calendar';
import { bdNow, countPoints, forecast, isApproved, liveTasks, managedTeams, monthName, myTasks, nameOf, periodLabel, periodTotals, pointDone, seesAll, teamRows } from '../model/close';
import type { TeamRow } from '../model/close';
import { answer, needsYou } from '../model/insights';
import type { Answer, CardAction, NeedCard } from '../model/insights';
import { useClose } from '../state/useClose';
import { CloseGlance } from './CloseGlance';
import { clickable, clickSx, greeting } from './display';
import { StatTile } from './StatTile';

const CHIPS = ['Who is behind?', 'Show variances above threshold', 'Compare with last month', 'What waits for review?', 'Are we ready to lock?'];

function TeamTile({ row }: { row: TeamRow }) {
  const { state } = useClose();
  const navigate = useNavigate();
  const open = () => void navigate(`${paths.checklist}?team=${row.team.id}`);
  const owner = state.users.find((u) => u.id === row.team.ownerId);
  const pct = row.total ? (row.done / row.total) * 100 : 0;
  const tag = row.status === 'Done' ? <Tag size="sm" variant="success" icon={<CheckIcon />} label="Done" /> : row.status === 'Behind' ? <Tag size="sm" variant="warning" icon={<ClockIcon />} label="Behind" /> : <Tag size="sm" variant="success" appearance="outline" icon={<CheckIcon />} label="On track" />;
  return (
    <Card component="article" {...clickable(open, `Open the ${row.team.name} checklist`)} sx={{ height: '100%', ...clickSx(open), ...(row.status === 'Behind' ? { outline: '1px solid', outlineColor: 'warning.main' } : {}) }}>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
            <Typography variant="h6" component="h3">
              {row.team.name}
            </Typography>
            {tag}
          </Stack>
          <Typography variant="body1">
            <Typography component="span" variant="h4">
              {row.done}
            </Typography>
            <Typography component="span" variant="body2" color="text.secondary">{` of ${row.total} done`}</Typography>
          </Typography>
          <LinearProgress variant="determinate" value={pct} color={row.status === 'Done' ? 'success' : row.status === 'Behind' ? 'error' : 'primary'} />
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Avatar size="sm">{owner?.initials ?? ''}</Avatar>
            <Typography variant="body2" color="text.secondary">
              {owner?.name}
            </Typography>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

function NeedCardView({ card, onDismiss }: { card: NeedCard; onDismiss: () => void }) {
  const { state, run } = useClose();
  const firstNameOf = (id: string) => nameOf(state, id).split(' ')[0] ?? '';
  const navigate = useNavigate();
  const { success, error } = useSnackbar();
  const act = (a: CardAction) => {
    if (a.kind === 'open' || a.kind === 'message') void navigate(`${paths.myTasks}?task=${a.taskId}${a.kind === 'message' ? '&chat=1' : ''}`);
    else if (a.kind === 'remind') {
      const r = run((s, u) => sendReminder(s, u, a.taskIds));
      if (r.ok) success(r.info ?? 'Reminder sent.');
      else error(r.error);
    } else if (a.kind === 'move') {
      for (const id of a.taskIds) {
        const r = run((s, u) => reassign(s, u, id, 'checker', a.toId));
        if (!r.ok) {
          error(r.error);
          return;
        }
      }
      success(`${a.taskIds.length} reviews moved to ${firstNameOf(a.toId)}.`);
      onDismiss();
    } else {
      const to = { review: a.taskId ? pathTo(paths.review, { taskId: a.taskId }) : paths.checklist, suggestions: paths.suggestions, inbox: paths.dataInbox, settings: `${paths.settings}?tab=history`, final: paths.finalReview, mytasks: paths.myTasks, checklist: paths.checklist }[a.to];
      void navigate(to);
    }
  };
  return (
    <Card component="article">
      <CardContent>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
          <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
              <Typography variant="h6" component="h3">
                {card.title}
              </Typography>
              <Tag size="sm" variant={card.tag.variant} label={card.tag.label} />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {card.text}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
            {card.actions.map((a, i) => (
              <Button key={a.label} size="sm" variant={i === 0 ? 'primary' : 'secondary'} appearance={i === 0 ? 'contained' : 'outline'} onClick={() => act(a)}>
                {a.label}
              </Button>
            ))}
            {card.actions.some((a) => a.kind === 'move') && (
              <Button size="sm" variant="secondary" appearance="outline" onClick={onDismiss}>
                Not now
              </Button>
            )}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

function AskBox() {
  const { state, period } = useClose();
  const [q, setQ] = useState('');
  const [log, setLog] = useState<{ id: number; q: string; a: Answer }[]>([]);
  const ask = (text: string) => {
    if (!text.trim()) return;
    setLog((l) => [...l, { id: l.length + 1, q: text, a: answer(state, period, text) }]);
    setQ('');
  };
  return (
    <Stack spacing={2}>
      {log.map((x) => (
        <Stack key={x.id} spacing={1}>
          <Typography variant="body2" sx={{ fontWeight: 600, alignSelf: 'flex-end' }}>
            {x.q}
          </Typography>
          <Card>
            <CardContent>
              <Stack spacing={0.5}>
                <Typography variant="body1">{x.a.text}</Typography>
                {x.a.rows.map((r) => (
                  <Typography key={r} variant="body2" color="text.secondary">
                    {`• ${r}`}
                  </Typography>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      ))}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {CHIPS.map((c) => (
          <Button key={c} size="sm" variant="secondary" appearance="outline" onClick={() => ask(c)}>
            {c}
          </Button>
        ))}
      </Stack>
      <Stack
        component="form"
        direction="row"
        spacing={1}
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <TextField placeholder="Ask about the close… (answers from close data only, read-only)" value={q} onChange={(e) => setQ(e.target.value)} fullWidth />
        <Button type="submit" aria-label="Ask" startIcon={<PaperPlaneRightIcon />}>
          Ask
        </Button>
      </Stack>
    </Stack>
  );
}

function MyWork() {
  const { state, period, user } = useClose();
  const navigate = useNavigate();
  const mine = myTasks(state, period, user.id);
  const bd = bdNow(state, period);
  const c = countPoints(mine.flatMap((t) => t.points));
  const dueToday = mine.filter((t) => t.dueBd === bd && !t.points.every(pointDone)).length;
  const late = mine.filter((t) => t.dueBd < bd && !t.points.every(pointDone)).length;
  return (
    <Card component="section">
      <CardContent>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
          <Stack sx={{ flex: 1 }} spacing={1}>
            <Typography variant="h6" component="h2">
              {`${c.done} of ${c.total} of your checklist points are done`}
            </Typography>
            <LinearProgress variant="determinate" value={c.total ? (c.done / c.total) * 100 : 0} />
            <Typography variant="body2" color="text.secondary">
              {`${mine.length} accounts · ${dueToday} due today · ${late} overdue · ${c.inProcess} in process`}
            </Typography>
          </Stack>
          <Button onClick={() => void navigate(paths.myTasks)}>
            Open my tasks
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}

/**
 * The home screen. The Controller sees the whole close; a manager sees
 * their teams and queues; a maker sees their own work first. Every number
 * comes from the checklist records.
 */
export function DashboardScreen() {
  const { state, period, user } = useClose();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const t = periodTotals(state, period);
  const bd = bdNow(state, period);
  const f = forecast(state, period);
  const rows = teamRows(state, period);
  const all = seesAll(user);
  const mine = new Set([...managedTeams(state, user.id), ...user.teams]);
  const shownRows = all ? rows : rows.filter((r) => mine.has(r.team.id));
  const cards = needsYou(state, period, user.id).filter((c) => !dismissed.has(c.id));
  const visibleCards = showAll ? cards : cards.slice(0, 3);
  const findings = state.findings;
  const pct = t.total ? Math.round((t.done / t.total) * 100) : 0;
  const staff = user.role === 'Staff accountant' || user.role === 'FP&A';
  const kc = liveTasks(period).filter((x) => x.keyControl);
  const nothingYet = liveTasks(period).length === 0;
  const status = period.status === 'Locked' ? `The ${monthName(period)} close is locked.` : nothingYet ? `The ${monthName(period)} close has not started: the checklist is built once the TB is loaded.` : `Day ${Math.max(0, bd)} of 5. The ${monthName(period)} close is ${f.bd <= 5 ? 'on track for BD+5' : `at risk: forecast ${bdLabel(f.bd)}`}.`;
  const count = ['No things', 'One thing', 'Two things', 'Three things'][visibleCards.length] ?? `${visibleCards.length} things`;

  return (
    <Stack direction="row" sx={{ minHeight: '100%' }}>
      <Stack spacing={4} sx={{ flex: 1, minWidth: 0, p: { xs: 2, md: 4 }, maxWidth: 1120, mx: 'auto' }}>
        <Stack spacing={1}>
          <Typography variant="h3" component="h2">{`${greeting(state.now)}, ${user.name.split(' ')[0] ?? ''}`}</Typography>
          <Typography variant="body1" color="text.secondary">
            {status}
          </Typography>
        </Stack>

        {staff && <MyWork />}

        {!nothingYet && (
          <Stack direction="row" spacing={2}>
            <Avatar size="md" aria-hidden>
              <SparkleIcon />
            </Avatar>
            <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary">
                {timeOf(state.now)}
              </Typography>
              <Typography variant="body1">{`Here is where the close stands. ${period.tbLoads.some((l) => l.source === 'ERP refresh') ? 'The BD+4 trial balance refresh has run.' : 'The trial balance refresh runs automatically on BD+4.'}`}</Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, lg: 3 }}>
                  <StatTile label="Complete" value={`${pct}%`} hint={`${t.done} of ${t.total} points`} onClick={() => void navigate(paths.checklist)} />
                </Grid>
                <Grid size={{ xs: 6, lg: 3 }}>
                  <StatTile label="Overdue" value={t.overdue} hint={`${t.escalatedToController} escalated to ${user.role === 'Controller' ? 'you' : nameOf(state, 'mchen')}`} tone={t.overdue ? 'error' : 'default'} onClick={() => void navigate(`${paths.checklist}?due=overdue`)} />
                </Grid>
                <Grid size={{ xs: 6, lg: 3 }}>
                  <StatTile label="Open findings" value={findings.filter((x) => !x.resolved).length} hint={`${findings.filter((x) => x.resolved).length} of ${findings.length} resolved`} onClick={() => void navigate(paths.finalReview)} />
                </Grid>
                <Grid size={{ xs: 6, lg: 3 }}>
                  {user.role === 'Internal audit' ? <StatTile label="Key controls" value={`${kc.filter(isApproved).length} of ${kc.length}`} hint="key control tasks approved" onClick={() => void navigate(`${paths.checklist}?kc=1`)} /> : <StatTile label="Forecast" value={bdLabel(f.bd)} hint={`${f.likely}% likely`} tone={f.bd <= 5 ? 'success' : 'error'} onClick={() => void navigate(paths.finalReview)} />}
                </Grid>
              </Grid>
            </Stack>
          </Stack>
        )}

        {shownRows.length > 0 && !nothingYet && (
          <Stack spacing={2} component="section">
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography variant="h5" component="h2">
                {all ? 'Teams' : shownRows.length === 1 ? 'Your team' : 'Your teams'}
              </Typography>
              <Link component={RouterLink} to={paths.checklist}>
                Open checklist
              </Link>
            </Stack>
            <Grid container spacing={2}>
              {shownRows.map((r) => (
                <Grid key={r.team.id} size={{ xs: 12, sm: 6, lg: shownRows.length > 4 ? 3 : 6 }}>
                  <TeamTile row={r} />
                </Grid>
              ))}
            </Grid>
          </Stack>
        )}

        <Stack spacing={2} component="section">
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Avatar size="md" aria-hidden>
              <SparkleIcon />
            </Avatar>
            <Typography variant="h6" component="h2">
              {cards.length === 0 ? 'Nothing needs you right now.' : `${count} need${visibleCards.length === 1 ? 's' : ''} you today.`}
            </Typography>
          </Stack>
          {visibleCards.map((c) => (
            <NeedCardView key={c.id} card={c} onDismiss={() => setDismissed((d) => new Set([...d, c.id]))} />
          ))}
          {cards.length > 3 && (
            <Button variant="secondary" appearance="text" onClick={() => setShowAll((v) => !v)} sx={{ alignSelf: 'flex-start' }}>
              {showAll ? 'Show fewer' : `Show ${cards.length - 3} more`}
            </Button>
          )}
        </Stack>

        <AskBox />
        <Typography variant="caption" color="text.secondary">
          {`${periodLabel(period)} · ${state.scope}`}
        </Typography>
      </Stack>
      <Box sx={{ width: 340, flexShrink: 0, borderLeft: 1, borderColor: 'divider', p: 3, display: { xs: 'none', xl: 'block' } }}>
        <CloseGlance />
      </Box>
    </Stack>
  );
}
