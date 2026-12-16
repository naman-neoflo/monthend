import { Button, Link, Stack, TextField, Typography } from '@neofloai/atoms';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';

import { paths } from '@/shared/config/paths';

import { runReminders } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { Panel } from './Panel';
import { useRun } from './useRun';

/** Test mode for the 9:00 daily job: run one day's reminders now. */
export function RemindersPanel() {
  const { asOf, period } = useClosure();
  const run = useRun();
  const [date, setDate] = useState(asOf);
  return (
    <Panel title="Reminders · test mode" subheader="The daily job runs at 9:00 on working days. Run a day now to test the rules; running it twice sends nothing new.">
      <Stack direction="row" sx={{ gap: 2, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <TextField label="Run reminders for" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Button disabled={!date || period.status !== 'published'} onClick={() => run(null, runReminders, date)}>
          Run reminders now
        </Button>
        <Typography variant="body2" color="text.secondary">
          {'See what went out in '}
          <Link component={RouterLink} to={`${paths.notifications}?tab=email`}>
            Notifications · Email outbox
          </Link>
        </Typography>
      </Stack>
    </Panel>
  );
}
