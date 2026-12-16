import { Button, Card, CardHeader, Grid, MenuItem, Select, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, useSnackbar } from '@neofloai/atoms';
import { MagnifyingGlassIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { downloadBytes } from '@/shared/lib/download';
import { workbook } from '@/shared/lib/xlsx';
import { dayLabel, formatDayShort, formatShort } from '@/shared/lib/workday';

import { dueDate } from '../model/calendar';
import { fileStem, workbookSheets } from '../model/exports';
import { formatMoney } from '../model/money';
import { canPrepareRecs, isController, shortName } from '../model/people';
import { REC_STATUS_LABEL, difference, recStatus } from '../model/status';
import type { RecStatus } from '../model/status';
import { useClosure } from '../state/useClosure';
import { AddAccountDialog } from './AddAccountDialog';
import { Amount } from './Amount';
import { ImportTbDialog } from './ImportTbDialog';
import { Kpi } from './Kpi';
import { RecDialog } from './RecDialog';
import { RecStatusTag } from './RecStatusTag';
import { Screen } from './Screen';

const ALL = 'all';
const CATEGORIES = ['Asset', 'Liability', 'Equity'] as const;
const PLURAL: Record<(typeof CATEGORIES)[number], string> = { Asset: 'Assets', Liability: 'Liabilities', Equity: 'Equity' };
const STATUSES: RecStatus[] = ['not_started', 'preparing', 'difference', 'awaiting_review', 'reconciled'];

/** Screen 4: the 28 balance sheet accounts by category, against the materiality threshold. */
export function ReconciliationsScreen() {
  const { state, period, recs, user, locked, today } = useClosure();
  const { success } = useSnackbar();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState(() => params.get('status') ?? ALL);
  const [preparer, setPreparer] = useState(ALL);
  const [importing, setImporting] = useState(false);
  const [adding, setAdding] = useState(false);
  const opened = params.get('account');
  const pick = (s: RecStatus) => setStatus((cur) => (cur === s ? ALL : s));
  const threshold = state.company.materialityThreshold;
  const rows = recs.map((r) => ({ r, a: state.accounts.find((x) => x.number === r.accountNumber), s: recStatus(r, threshold) }));
  const count = (s: RecStatus) => rows.filter((x) => x.s === s).length;
  const due = dueDate(period.monthEnd, 3, state.holidays);
  const people = state.users.filter((u) => recs.some((r) => (r.preparerId ?? r.ownerId) === u.id));
  const filtered = rows.filter(
    ({ r, a, s }) =>
      (!q.trim() || `${r.accountNumber} ${a?.name ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())) &&
      (category === ALL || a?.category === category) &&
      (status === ALL || s === status) &&
      (preparer === ALL || (r.preparerId ?? r.ownerId) === preparer),
  );
  const openAccount = (n: string | null) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (n) next.set('account', n);
      else next.delete('account');
      return next;
    });
  const exportTracker = () => {
    const sheet = workbookSheets(state, period, today).find((s) => s.name === 'BS Recon Tracker');
    if (!sheet) return;
    const name = `BS Recon Tracker - ${fileStem(period)}.xlsx`;
    downloadBytes(name, workbook([sheet]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    success(`${name} downloaded.`);
  };

  return (
    <Screen
      showScope
      eyebrow={`Trial balance as of ${formatShort(period.monthEnd)}, ${period.monthEnd.slice(0, 4)} · materiality threshold ${formatMoney(threshold)}`}
      title="Balance sheet reconciliations"
      actions={
        <>
          <Button variant="secondary" appearance="outline" disabled={locked || !canPrepareRecs(user)} onClick={() => setImporting(true)}>
            Import trial balance
          </Button>
          <Button variant="secondary" appearance="outline" onClick={exportTracker}>
            Export tracker
          </Button>
          <Button disabled={!isController(user)} onClick={() => setAdding(true)}>
            + Add account
          </Button>
        </>
      }
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Accounts reconciled" onClick={() => pick('reconciled')} selected={status === 'reconciled'} value={count('reconciled')} of={`/ ${rows.length}`} detail={`${Math.round((count('reconciled') / Math.max(1, rows.length)) * 100)}% of accounts`} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="With differences" onClick={() => pick('difference')} selected={status === 'difference'} value={count('difference')} tone={count('difference') ? 'warning' : undefined} detail={`Over the ${formatMoney(threshold)} threshold`} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Awaiting review" onClick={() => pick('awaiting_review')} selected={status === 'awaiting_review'} value={count('awaiting_review')} detail="Prepared, not yet reviewed" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="In preparation" onClick={() => pick('preparing')} selected={status === 'preparing'} value={count('preparing')} detail="Support balance not entered or not signed" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
          <Kpi label="Not started" onClick={() => pick('not_started')} selected={status === 'not_started'} value={count('not_started')} detail={`Due ${dayLabel(3)} · ${formatDayShort(due)}`} />
        </Grid>
      </Grid>

      <Card component="section">
        <Grid container spacing={2} sx={{ p: 2 }}>
          <Grid size={{ xs: 12, md: 5 }}>
            <TextField label="Search" placeholder="Account number or name" value={q} onChange={(e) => setQ(e.target.value)} startAdornment={<MagnifyingGlassIcon />} fullWidth />
          </Grid>
          <Grid size={{ xs: 4, md: 'grow' }}>
            <Select label="Category" value={category} onChange={(e) => setCategory(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>All categories</MenuItem>
              {CATEGORIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {PLURAL[c]}
                </MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 4, md: 'grow' }}>
            <Select label="Status" value={status} onChange={(e) => setStatus(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>Any status</MenuItem>
              {STATUSES.map((s) => (
                <MenuItem key={s} value={s}>
                  {REC_STATUS_LABEL[s]}
                </MenuItem>
              ))}
            </Select>
          </Grid>
          <Grid size={{ xs: 4, md: 'grow' }}>
            <Select label="Preparer" value={preparer} onChange={(e) => setPreparer(String(e.target.value))} fullWidth>
              <MenuItem value={ALL}>All preparers</MenuItem>
              {people.map((u) => (
                <MenuItem key={u.id} value={u.id}>
                  {u.name}
                </MenuItem>
              ))}
            </Select>
          </Grid>
        </Grid>
      </Card>

      {CATEGORIES.map((cat) => {
        const all = rows.filter((x) => x.a?.category === cat);
        const shown = filtered.filter((x) => x.a?.category === cat);
        if (shown.length === 0) return null;
        return (
          <Card key={cat} component="section">
            <CardHeader title={PLURAL[cat]} action={<Typography variant="body2" color="text.secondary">{`${all.length} accounts · ${all.filter((x) => x.s === 'reconciled').length} reconciled`}</Typography>} />
            <TableContainer>
              <Table size="sm">
                <TableHead>
                  <TableRow>
                    <TableCell>Acct #</TableCell>
                    <TableCell>Account name</TableCell>
                    <TableCell>Support source</TableCell>
                    <TableCell align="right">GL balance ($)</TableCell>
                    <TableCell align="right">Support ($)</TableCell>
                    <TableCell align="right">Difference</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Preparer</TableCell>
                    <TableCell>Reviewer</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shown.map(({ r, a, s }) => (
                    <TableRow key={r.accountNumber} hover sx={{ cursor: 'pointer' }} onClick={() => openAccount(r.accountNumber)}>
                      <TableCell>{r.accountNumber}</TableCell>
                      <TableCell sx={{ fontWeight: 600, whiteSpace: 'normal' }}>{a?.name}</TableCell>
                      <TableCell sx={{ whiteSpace: 'normal' }}>{a?.source}</TableCell>
                      <TableCell align="right">
                        <Amount value={r.glBalance} />
                      </TableCell>
                      <TableCell align="right">
                        <Amount value={r.supportBalance} />
                      </TableCell>
                      <TableCell align="right">
                        <Amount value={difference(r)} tone={s === 'difference' ? 'warning' : undefined} />
                      </TableCell>
                      <TableCell>
                        <RecStatusTag status={s} />
                      </TableCell>
                      <TableCell>{shortName(state.users, r.preparerId ?? r.ownerId)}</TableCell>
                      <TableCell>{shortName(state.users, r.reviewerId)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        );
      })}
      <Typography variant="body2" color="text.secondary">
        Difference = GL balance − support balance. An account is Reconciled when the absolute difference is at or below the materiality threshold and both preparer and reviewer have signed. Credits shown in brackets. Click an account to work it.
      </Typography>
      {opened && rows.some((x) => x.r.accountNumber === opened) && <RecDialog key={opened} account={opened} onClose={() => openAccount(null)} />}
      {importing && <ImportTbDialog open={importing} onClose={() => setImporting(false)} />}
      {adding && <AddAccountDialog open={adding} onClose={() => setAdding(false)} />}
    </Screen>
  );
}
