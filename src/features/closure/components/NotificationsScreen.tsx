import { Box, Button, Card, Checkbox, Grid, Link, MenuItem, Select, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Tag, TextField, ToggleButton, Typography } from '@neofloai/atoms';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { downloadText } from '@/shared/lib/download';

import { isController, shortName } from '../model/people';
import { ALWAYS_EMAILED, NOTICE_CODES, NOTICE_LABEL, preferenceOf } from '../model/notices';
import type { NoticeCode } from '../model/types';
import { acknowledgeCalendar, setPreference } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { noticeTarget } from './noticeLink';
import { Panel } from './Panel';
import { Screen } from './Screen';
import { useRun } from './useRun';

const ALL = 'all';
const TABS = ['inbox', 'email', 'preferences'] as const;
type TabKey = (typeof TABS)[number];
const TIME_ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Asia/Kolkata'];

function isTab(v: unknown): v is TabKey {
  return TABS.some((t) => t === v);
}

/** Every notice for this profile, the emails it was sent, and email preferences. */
export function NotificationsScreen() {
  const { state, period, user, markRead } = useClosure();
  const run = useRun();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: TabKey = isTab(tabParam) ? tabParam : 'inbox';
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [type, setType] = useState<string>(ALL);
  const [everyone, setEveryone] = useState(false);
  const me = user?.id ?? '';
  const mine = state.notifications.filter((n) => n.userId === me).toReversed();
  const shown = mine.filter((n) => (!unreadOnly || !n.read) && (type === ALL || n.code === type));
  const unread = mine.filter((n) => !n.read).length;
  const emails = state.emails.filter((e) => everyone || e.userId === me).toReversed();
  const pref = preferenceOf(state, me);
  const acked = period.acknowledgements.some((a) => a.userId === me);

  return (
    <Screen
      eyebrow="In the app at once · by email at once or in the 9:00 digest"
      title="Notifications"
      actions={
        unread > 0 ? (
          <Button variant="secondary" appearance="outline" onClick={() => markRead()}>
            Mark all as read
          </Button>
        ) : undefined
      }
    >
      <Tabs value={tab} onChange={(_, next) => setParams(next === 'inbox' ? {} : { tab: String(next) })} aria-label="Notifications">
        <Tab label="Inbox" value="inbox" count={unread} />
        <Tab label="Email outbox" value="email" count={emails.length} />
        <Tab label="Preferences" value="preferences" />
      </Tabs>

      {tab === 'inbox' && (
        <Card component="section">
          <Stack direction="row" sx={{ p: 2, gap: 2, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Select label="Type" value={type} onChange={(e) => setType(String(e.target.value))} sx={{ minWidth: 240 }}>
              <MenuItem value={ALL}>All types</MenuItem>
              {NOTICE_CODES.map((c) => (
                <MenuItem key={c} value={c}>{`${c} · ${NOTICE_LABEL[c]} (${mine.filter((n) => n.code === c).length})`}</MenuItem>
              ))}
            </Select>
            <ToggleButton value="unread" selected={unreadOnly} onChange={() => setUnreadOnly(!unreadOnly)}>
              {`Unread · ${unread}`}
            </ToggleButton>
          </Stack>
          <TableContainer>
            <Table size="sm">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: '55%' }}>Notice</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Sent</TableCell>
                  <TableCell>Channel</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography variant="body2" color="text.secondary">
                        Nothing here.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
                {shown.map((n) => (
                  <TableRow key={n.id} hover>
                    <TableCell sx={{ whiteSpace: 'normal' }} secondary={n.text}>
                      <Link
                        component="button"
                        type="button"
                        sx={{ fontWeight: n.read ? 400 : 600, textAlign: 'left' }}
                        onClick={() => {
                          markRead([n.id]);
                          void navigate(noticeTarget(n.link));
                        }}
                      >
                        {n.title}
                      </Link>
                    </TableCell>
                    <TableCell>{`${n.code} · ${NOTICE_LABEL[n.code]}`}</TableCell>
                    <TableCell>{n.at.replace('T', ' ').slice(0, 16)}</TableCell>
                    <TableCell>{n.emailed ? 'In app + email' : 'In app'}</TableCell>
                    <TableCell align="right">
                      <Stack direction="row" sx={{ gap: 1, justifyContent: 'flex-end' }}>
                        {n.code === 'N1' && n.periodId === period.id && !acked && (
                          <Button size="sm" onClick={() => run('Thanks: the Controller can see you have confirmed.', acknowledgeCalendar)}>
                            Got it
                          </Button>
                        )}
                        {!n.read && (
                          <Button size="sm" variant="secondary" appearance="text" onClick={() => markRead([n.id])}>
                            Mark read
                          </Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {tab === 'email' && (
        <Card component="section">
          <Stack direction="row" sx={{ p: 2, gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
              The prototype has no mail server: every email the app would send is kept here, exactly as it would go out.
            </Typography>
            {isController(user) && <Checkbox label="Everyone's emails" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />}
          </Stack>
          <Stack sx={{ gap: 0 }}>
            {emails.length === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
                No emails yet.
              </Typography>
            )}
            {emails.slice(0, 60).map((e) => (
              <Box key={e.id} sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
                <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
                    {e.subject}
                  </Typography>
                  <Tag size="sm" variant={e.kind === 'digest' ? 'information' : 'secondary'} label={e.kind === 'digest' ? 'Morning digest' : NOTICE_LABEL[e.kind]} />
                </Stack>
                <Typography variant="caption" color="text.secondary">{`To ${shortName(state.users, e.userId)} <${e.to}> · ${e.at.replace('T', ' ').slice(0, 16)}`}</Typography>
                <Box component="pre" sx={{ m: 0, mt: 1, fontFamily: 'inherit', whiteSpace: 'pre-wrap' }}>
                  <Typography variant="body2" component="span">
                    {e.lines.join('\n')}
                  </Typography>
                </Box>
                {e.attachment && (
                  <Link component="button" type="button" variant="body2" onClick={() => downloadText(e.attachment?.fileName ?? 'close.ics', e.attachment?.content ?? '', 'text/calendar')}>
                    {`Attachment: ${e.attachment.fileName}`}
                  </Link>
                )}
              </Box>
            ))}
          </Stack>
        </Card>
      )}

      {tab === 'preferences' && user && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Panel title="Email me about" subheader="Every notice shows in the app. Calendar published, Overdue and Escalation are always emailed." flush>
              <TableContainer>
                <Table size="sm">
                  <TableBody>
                    {NOTICE_CODES.map((c: NoticeCode) => (
                      <TableRow key={c}>
                        <TableCell>{`${c} · ${NOTICE_LABEL[c]}`}</TableCell>
                        <TableCell align="right">
                          <Checkbox
                            label="Email"
                            checked={ALWAYS_EMAILED.has(c) || !pref.emailOff.includes(c)}
                            disabled={ALWAYS_EMAILED.has(c)}
                            onChange={(e) => run(null, setPreference, { ...pref, emailOff: e.target.checked ? pref.emailOff.filter((x) => x !== c) : [...pref.emailOff, c] })}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Panel>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Panel title="Morning digest" subheader="At most one email a day, on working days: Ready, due today, due tomorrow and overdue.">
              <Stack sx={{ gap: 2 }}>
                <TextField label="Digest time" type="time" value={pref.digestTime} onChange={(e) => run(null, setPreference, { ...pref, digestTime: e.target.value })} fullWidth />
                <Select label="Time zone" value={pref.timeZone} onChange={(e) => run(null, setPreference, { ...pref, timeZone: String(e.target.value) })} fullWidth>
                  {TIME_ZONES.map((z) => (
                    <MenuItem key={z} value={z}>
                      {z}
                    </MenuItem>
                  ))}
                </Select>
              </Stack>
            </Panel>
          </Grid>
        </Grid>
      )}
    </Screen>
  );
}
