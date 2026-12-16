import { Button, Card, CardHeader, MenuItem, Select, Table, TableBody, TableCell, TableContainer, TableRow, Typography } from '@neofloai/atoms';
import { useState } from 'react';

import { dayLabel, formatShort } from '@/shared/lib/workday';

import { dueDate } from '../model/calendar';
import { isController } from '../model/people';
import { setManualDate } from '../model/workflow';
import { useClosure } from '../state/useClosure';
import { ReasonDialog } from './ReasonDialog';
import { usePublishedChange } from './usePublishedChange';
import { useRun } from './useRun';

/** Single task dates the Controller set by hand, and a way to set one. */
export function ManualDatesPanel() {
  const { state, period, allViews, user, locked, simulate } = useClosure();
  const run = useRun();
  const guard = usePublishedChange();
  const [ref, setRef] = useState(allViews[0]?.task.ref ?? '');
  const [open, setOpen] = useState(false);
  const manual = allViews.filter((v) => v.task.dueManual);
  const target = allViews.find((v) => v.task.ref === ref);
  const admin = isController(user) && !locked;

  return (
    <Card component="section">
      <CardHeader
        title="Manual due dates"
        subheader="A date set by hand stays put when holidays or month-end change."
        action={
          <Button size="sm" variant="secondary" appearance="outline" disabled={!admin} onClick={() => setOpen(true)}>
            Set a task date
          </Button>
        }
      />
      <TableContainer>
        <Table size="sm">
          <TableBody>
            {manual.length === 0 && (
              <TableRow>
                <TableCell>
                  <Typography variant="body2" color="text.secondary">
                    Every task follows its close day.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {manual.map((v) => (
              <TableRow key={v.task.ref}>
                <TableCell secondary={v.task.manualReason}>{`${v.task.ref} ${v.task.name}`}</TableCell>
                <TableCell>{`${formatShort(v.due)} (calculated ${formatShort(dueDate(period.monthEnd, v.task.closeDay, state.holidays))})`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {open && target && (
        <ReasonDialog
          title="Set a task's due date"
          subtitle="Logged, and kept when holidays or month-end change."
          confirmLabel="Set date"
          date={target.due}
          placeholder="e.g. Valuation report arrives Monday"
          onClose={() => setOpen(false)}
          onClear={
            target.task.dueManual
              ? (reason) =>
                  guard.request(simulate(setManualDate, ref, null, reason), (why) => {
                    const done = run('Back to the calculated date.', setManualDate, ref, null, why || reason);
                    if (done) setOpen(false);
                    return done;
                  })
              : undefined
          }
          onConfirm={(reason, date) =>
            guard.request(simulate(setManualDate, ref, date, reason), (why) => {
              const done = run(`${ref} now due ${formatShort(date)}.`, setManualDate, ref, date, why || reason);
              if (done) setOpen(false);
              return done;
            })
          }
        >
          <Select label="Task" value={ref} onChange={(e) => setRef(String(e.target.value))} fullWidth>
            {allViews.map((v) => (
              <MenuItem key={v.task.ref} value={v.task.ref}>{`${v.task.ref} ${v.task.name} · ${dayLabel(v.task.closeDay)}`}</MenuItem>
            ))}
          </Select>
        </ReasonDialog>
      )}
      {guard.dialog}
    </Card>
  );
}
