import { downloadBytes, downloadText } from '@/shared/lib/download';
import { workbook } from '@/shared/lib/xlsx';
import { utf8, zip } from '@/shared/lib/zip';
import { formatLong } from '@/shared/lib/workday';

import { auditCsv, fileStem, workbookSheets } from '../model/exports';
import { lockReadiness } from '../model/readiness';
import { shortName } from '../model/people';
import type { ClosureState, Period } from '../model/types';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The workbook export: Instructions, Dashboard, Close Checklist, BS Recon Tracker. */
export function exportWorkbook(state: ClosureState, period: Period, today: string): string {
  const name = `Month End Close Checklist - ${fileStem(period)}.xlsx`;
  downloadBytes(name, workbook(workbookSheets(state, period, today)), XLSX);
  return name;
}

export function exportAudit(state: ClosureState, events: ClosureState['audit'], stem: string): string {
  const name = `Audit log - ${stem}.csv`;
  downloadText(name, auditCsv(state, events), 'text/csv');
  return name;
}

/**
 * The close pack for a period: the workbook, the audit log, a sign-off
 * summary, and every evidence file under its folder. Files uploaded in
 * this session go in as they are; the sample files are listed in the
 * manifest, because the prototype holds their details, not their bytes.
 */
export async function exportClosePack(state: ClosureState, period: Period, today: string): Promise<string> {
  const stem = fileStem(period);
  const entries = [
    { path: `Close pack ${stem}/Month End Close Checklist - ${stem}.xlsx`, data: workbook(workbookSheets(state, period, today)) },
    { path: `Close pack ${stem}/Audit log - ${stem}.csv`, data: utf8(auditCsv(state, state.audit.filter((e) => e.periodId === period.id))) },
  ];
  const r = lockReadiness(state, period);
  const summary = [
    `Close pack · ${state.company.name} · month-end ${formatLong(period.monthEnd)}`,
    `Status: ${period.status === 'locked' ? `Locked by ${shortName(state.users, period.lockedBy)} at ${period.lockedAt ?? ''}` : period.status === 'draft' ? 'Draft' : 'Published'}`,
    `Steps Complete or N/A: ${r.stepsDone} of ${r.stepsTotal}`,
    `Accounts reconciled and reviewed: ${r.accountsDone} of ${r.accountsTotal}`,
    `Task 6.6 Controller & CFO sign-off: ${r.signoffDone ? 'complete' : 'open'}`,
    '',
    'Evidence',
    ...period.evidence.map((e) => `${e.storagePath}${e.fileName}\t${e.size} bytes\t${shortName(state.users, e.uploadedBy)}\t${e.uploadedAt}${e.blob ? '' : '\t(sample: not in pack)'}`),
  ].join('\n');
  entries.push({ path: `Close pack ${stem}/Sign-off summary.txt`, data: utf8(summary) });
  const files = await Promise.all(
    period.evidence.map(async (e) => (e.blob ? { path: `Close pack ${stem}/${e.storagePath.replaceAll('\\', '/')}${e.fileName}`, data: new Uint8Array(await e.blob.arrayBuffer()) } : null)),
  );
  for (const f of files) if (f) entries.push(f);
  const name = `Close pack ${stem}.zip`;
  downloadBytes(name, zip(entries), 'application/zip');
  return name;
}

/** An archived period from before the app: its pack holds the summary the app keeps for it. */
export function exportArchivedPack(state: ClosureState, a: ClosureState['archived'][number]): string {
  const stem = `${formatLong(a.monthEnd).split(', ')[1]?.slice(0, 3) ?? ''}-${a.monthEnd.slice(2, 4)}`;
  const summary = [
    `Close pack · ${state.company.name} · month-end ${formatLong(a.monthEnd)}`,
    `Target close (D+5): ${formatLong(a.target)}`,
    `Locked on: ${formatLong(a.lockedOn)} (${a.closeDays})`,
    `Steps Complete or N/A: ${a.steps} of ${a.total}`,
    '',
    'This period was closed before the app. Its workpapers are filed under',
    `${state.company.evidenceRootPath}\\${a.monthEnd.slice(0, 7)}\\`,
  ].join('\n');
  const name = `Close pack ${stem}.zip`;
  downloadBytes(name, zip([{ path: `Close pack ${stem}/Sign-off summary.txt`, data: utf8(summary) }]), 'application/zip');
  return name;
}
