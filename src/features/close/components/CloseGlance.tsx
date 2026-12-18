import { Box, Divider, Stack, Step, StepLabel, Stepper, Typography } from '@neofloai/atoms';
import { surface } from '@neofloai/atoms/tokens';
import { useNavigate } from 'react-router';

import { paths } from '@/shared/config/paths';

import { modeColor } from '@/shared/lib/modeColor';

import { bdNow, periodTotals, stages } from '../model/close';
import { bdLabel } from '../model/calendar';
import { useClose } from '../state/useClose';
import { clickable, clickSx } from './display';
import { ProgressRing } from './ProgressRing';

/** Where each stage of the close is worked. */
const STAGE_TO = [paths.dataInbox, paths.suggestions, paths.checklist, paths.myTasks, paths.finalReview, paths.finalReview] as const;

/** The right rail: progress ring, the six stages and the one-line principle. */
export function CloseGlance() {
  const { state, period } = useClose();
  const t = periodTotals(state, period);
  const pct = t.total ? (t.done / t.total) * 100 : 0;
  const { list, active } = stages(state, period);
  const done = period.status === 'Locked';
  const navigate = useNavigate();
  const go = (to: string) => () => void navigate(to);
  return (
    <Stack spacing={3} component="aside" aria-label="Close at a glance">
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
        Close at a glance
      </Typography>
      <Stack direction="row" spacing={2} {...clickable(go(paths.checklist), 'Open the checklist')} sx={{ alignItems: 'center', borderRadius: 2, p: 1, m: -1, ...clickSx(go(paths.checklist)) }}>
        <ProgressRing value={pct} caption={bdLabel(Math.max(-3, Math.min(6, bdNow(state, period))))} color={pct >= 100 ? 'success' : 'primary'} />
        <Stack spacing={0.5}>
          <Typography variant="body1">
            <b>{t.total}</b> points
          </Typography>
          <Typography variant="body1">
            <b>{t.people}</b> people
          </Typography>
          <Typography variant="body1">
            <b>BD+5</b> target
          </Typography>
        </Stack>
      </Stack>
      <Divider />
      <Stepper activeStep={-1} orientation="vertical">
        {list.map((s, i) => (
          <Step key={s.label} completed={s.done || done} active={i === active}>
            <StepLabel {...clickable(go(STAGE_TO[i] ?? paths.dashboard), `${s.label}: open`)} sx={{ borderRadius: 1, ...clickSx(go(paths.checklist)) }} optional={<Typography variant="caption" color="text.secondary">{s.detail}</Typography>}>{s.label}</StepLabel>
          </Step>
        ))}
      </Stepper>
      <Divider />
      <Box sx={{ p: 2, borderRadius: 2, bgcolor: modeColor(surface.layers.card2) }}>
        <Typography variant="h6">The system suggests. People decide.</Typography>
        <Typography variant="body2" color="text.secondary">
          Managers approve suggested points, makers work them in the ERP and attach evidence, checkers sign off and the Controller locks the period.
        </Typography>
      </Box>
    </Stack>
  );
}
