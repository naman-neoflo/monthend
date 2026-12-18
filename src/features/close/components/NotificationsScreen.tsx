import { Alert, Button, Card, CardContent, Grid, Stack, Tab, Tabs, Tag, Typography } from '@neofloai/atoms';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { markRead } from '../model/actions';
import { stamp } from '../model/calendar';
import { nameOf } from '../model/close';
import { useClose } from '../state/useClose';
import { PageIntro } from './PageIntro';

/**
 * This person's notices, and the emails the close would have sent them.
 * Email cannot leave a prototype, so it lands in this outbox instead.
 */
export function NotificationsScreen() {
  const { state, user, update } = useClose();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'app' | 'email'>('app');
  const notices = state.notices.filter((n) => n.userId === user.id);
  const emails = state.emails.filter((e) => e.userId === user.id);
  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title="Notifications"
        subtitle={`${user.name} · ${notices.filter((n) => !n.read).length} unread`}
        actions={
          <Button variant="secondary" appearance="outline" onClick={() => update((s, u) => markRead(s, u))}>
            Mark all as read
          </Button>
        }
      />
      <Tabs value={tab} onChange={(_, v: unknown) => setTab(v === 'email' ? 'email' : 'app')}>
        <Tab value="app" label={`In the app (${notices.length})`} />
        <Tab value="email" label={`Email outbox (${emails.length})`} />
      </Tabs>
      {tab === 'app' && (
        <Stack spacing={1.5}>
          {notices.length === 0 && <Alert severity="info">No notifications.</Alert>}
          {notices.map((n) => (
            <Card key={n.id}>
              <CardContent>
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
                  <Stack spacing={0.5} sx={{ flex: 1 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                      {!n.read && <Tag size="sm" variant="primary" label="New" />}
                      <Tag size="sm" variant={n.event === 'Escalation' || n.event === 'Overdue' ? 'error' : 'secondary'} label={n.event} />
                      <Typography variant="body1" sx={{ fontWeight: n.read ? 400 : 600 }}>
                        {n.title}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {n.text}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{`${stamp(n.at)}${n.emailed ? ' · also emailed' : ''}`}</Typography>
                  </Stack>
                  <Button
                    size="sm"
                    variant="secondary"
                    appearance="outline"
                    onClick={() => {
                      update((s, u) => markRead(s, u, n.id));
                      void navigate(n.link);
                    }}
                  >
                    Open
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
      {tab === 'email' && (
        <Grid container spacing={2}>
          {emails.length === 0 && (
            <Grid size={12}>
              <Alert severity="info">No emails yet.</Alert>
            </Grid>
          )}
          {emails.map((e) => (
            <Grid key={e.id} size={{ xs: 12, lg: 6 }}>
              <Card sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="caption" color="text.secondary">{`To ${nameOf(state, e.userId)} <${state.users.find((u) => u.id === e.userId)?.email ?? ''}> · ${stamp(e.at)} · ${e.kind}`}</Typography>
                  <Typography variant="h6">{e.subject}</Typography>
                  <Stack spacing={0.25} sx={{ mt: 1 }}>
                    {e.lines.map((l) => (
                      <Typography key={l} variant="body2" color="text.secondary">
                        {l}
                      </Typography>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Stack>
  );
}
