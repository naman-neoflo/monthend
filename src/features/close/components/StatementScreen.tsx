import { Alert, Button, Card, CardContent, CardHeader, Grid, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tag, Typography } from '@neofloai/atoms';
import { DownloadSimpleIcon } from '@neofloai/atoms/icons';
import { useState } from 'react';

import { downloadBytes } from '@/shared/lib/download';

import { accountOf, nameOf, periodBalances, periodLabel } from '../model/close';
import { statementsWorkbook } from '../model/exports';
import { balanceSheet, profitAndLoss, shownAmount } from '../model/statements';
import type { StatementRow } from '../model/statements';
import { useClose } from '../state/useClose';
import { eps, money, thousands } from './display';
import { PageIntro } from './PageIntro';

/**
 * Balance sheet (ASC 210) or statement of operations (ASC 220) from the
 * latest validated TB. Preliminary until the period is locked. Click a
 * line to see the accounts behind it.
 */
export function StatementScreen({ kind }: { kind: 'bs' | 'pl' }) {
  const { state, period } = useClose();
  const [open, setOpen] = useState<StatementRow | null>(null);
  const b = periodBalances(state, period);
  const label = periodLabel(period);
  const final = period.status === 'Locked';
  const title = kind === 'bs' ? 'Balance sheet' : 'Profit and loss';
  if (!b) {
    return (
      <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
        <PageIntro title={title} subtitle={label} />
        <Alert severity="info">No validated trial balance for this period yet. Statements appear once the TB is loaded.</Alert>
      </Stack>
    );
  }
  const rows = kind === 'bs' ? balanceSheet(state.accounts, b.current, b.prior) : profitAndLoss(state.accounts, b.month, b.priorMonth, b.current, state.isPublic);
  const heads = kind === 'bs' ? [label, 'Prior month-end'] : ['This month', 'Last month', 'Year to date'];
  const assets = rows.find((r) => r.key === 'ta')?.values[0] ?? 0;
  const le = rows.find((r) => r.key === 'tle')?.values[0] ?? 0;
  const balanced = Math.abs(assets - le) < 1;
  const tb = period.tbLoads.toReversed().find((l) => l.status === 'Validated');

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, md: 4 } }}>
      <PageIntro
        title={
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <span>{title}</span>
            <Tag variant={final ? 'success' : 'warning'} label={final ? 'Final' : 'Preliminary'} />
          </Stack>
        }
        subtitle={`${state.companyName} · ${label} · in $ thousands · from TB v${tb?.version ?? 1} (${tb?.source ?? ''}${tb ? `, ${nameOf(state, tb.loadedBy)}` : ''})`}
        actions={
          <Button
            variant="secondary"
            appearance="outline"
            startIcon={<DownloadSimpleIcon />}
            onClick={() => {
              const wb = statementsWorkbook(state, period);
              if (wb) downloadBytes(`Financial-statements-${period.monthEnd.slice(0, 7)}.xlsx`, wb, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            }}
          >
            Export to Excel
          </Button>
        }
      />
      {!final && <Alert severity="info">Preliminary: figures change as accounts are adjusted and the BD+4 refresh loads. They become final when the period is locked.</Alert>}
      {kind === 'bs' && <Alert severity={balanced ? 'success' : 'error'}>{balanced ? `Total assets equal total liabilities and equity (${thousands(assets)}).` : `Out of balance by ${money(assets - le)}.`}</Alert>}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: open ? 8 : 12 }}>
          <Card>
            <TableContainer>
              <Table aria-label={title}>
                <TableHead>
                  <TableRow>
                    <TableCell />
                    {heads.map((h) => (
                      <TableCell key={h} align="right">
                        {h}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((r) => {
                    const strong = r.kind === 'subtotal' || r.kind === 'total' || r.kind === 'heading';
                    return (
                      <TableRow key={r.key} hover={r.kind === 'line'} selected={open?.key === r.key} onClick={r.accounts?.length ? () => setOpen(r) : undefined} sx={r.accounts?.length ? { cursor: 'pointer' } : undefined}>
                        <TableCell sx={{ pl: r.indent ? 4 : 2 }}>
                          <Typography variant="body2" sx={{ fontWeight: strong ? 700 : 400 }}>
                            {r.label}
                          </Typography>
                        </TableCell>
                        {r.kind === 'heading'
                          ? heads.map((h) => <TableCell key={h} />)
                          : r.values.map((v, i) => (
                              <TableCell key={heads[i] ?? i} align="right" sx={{ fontWeight: strong ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}>
                                {r.key.startsWith('eps-') ? eps(v) : r.key.startsWith('sh-') ? Math.round(v).toLocaleString('en-US') : thousands(v)}
                              </TableCell>
                            ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Grid>
        {open && (
          <Grid size={{ xs: 12, lg: 4 }}>
            <Card>
              <CardHeader title={open.label} subheader="Accounts behind this line" action={<Button size="sm" variant="secondary" appearance="text" onClick={() => setOpen(null)}>Close</Button>} />
              <CardContent>
                <Stack spacing={1}>
                  {(open.accounts ?? []).map((code) => {
                    const a = accountOf(state, code);
                    if (!a) return null;
                    const v = shownAmount(a, kind === 'bs' ? b.current : b.month);
                    return (
                      <Stack key={code} direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="body2">{`${code} ${a.name}`}</Typography>
                        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {money(v)}
                        </Typography>
                      </Stack>
                    );
                  })}
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </Stack>
  );
}
