import { periodLabel } from './close';
import { linesFrom, tbCsv } from './tb';
import type { CloseState, Period } from './types';

export interface SampleFile {
  id: string;
  name: string;
  label: string;
  detail: string;
  text: string;
}

/**
 * Files a tester can drop into the Data inbox to see each path: a TB that
 * does not balance (AT-01), a corrected TB reload that moves balances
 * (AT-03) and a schedule with accounts that are not mapped yet. Built from
 * the period's ERP extract so the numbers tie to everything else.
 */
export function sampleFiles(state: CloseState, period: Period): SampleFile[] {
  const erp = state.erp[period.id];
  if (!erp) return [];
  const label = periodLabel(period);
  const tag = period.monthEnd.slice(0, 7);
  const v1 = linesFrom(state.accounts, erp.v1);
  const unbalanced = v1.map((l) => (l.account === '1200' ? Object.assign({}, l, { balance: l.balance + 12_450 }) : l));
  const refresh = linesFrom(state.accounts, erp.refresh);
  const schedule = [
    `Period,${period.monthEnd}`,
    'company,counterparty,account,name,currency,amount',
    'CA-01,US-01,2410,Intercompany payable US-01,CAD,-386000',
    'CA-01,US-01,2417,Intercompany royalty payable,CAD,-21400',
    'CA-01,US-01,1416,Intercompany cost recharge receivable,CAD,9300',
  ].join('\n');
  return [
    { id: 'unbalanced', name: `TB_${tag}_unbalanced.csv`, label: 'Trial balance that does not balance', detail: 'Debits exceed credits by $12,450. It is rejected before any checks run and the uploader is told why (AT-01).', text: tbCsv(period.monthEnd, unbalanced) },
    { id: 'reload', name: `TB_${tag}_corrected.csv`, label: 'Corrected trial balance (reload)', detail: `A later ${label} TB in which balances move. It becomes a new version; owners of moved accounts are told and new findings are proposed as follow-ups (AT-03).`, text: tbCsv(period.monthEnd, refresh) },
    { id: 'schedule', name: `IC_schedule_CA-01_${tag}.csv`, label: 'Intercompany schedule with unmapped accounts', detail: 'Two of its accounts are not in the mapping, so the file is held under Needs attention with a one-click fix.', text: schedule },
  ];
}
