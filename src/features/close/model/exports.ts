import type { Cell, Sheet } from '@/shared/lib/xlsx';
import { workbook } from '@/shared/lib/xlsx';
import { utf8, zip } from '@/shared/lib/zip';

import { bdLabel, stamp } from './calendar';
import { accountAmount, accountOf, countPoints, kpis, liveTasks, nameOf, periodBalances, periodLabel, teamName } from './close';
import { verifyChain } from './records';
import { balanceSheet, profitAndLoss } from './statements';
import type { StatementRow } from './statements';
import type { AuditEntry, CloseState, CloseTask, Period } from './types';

function csvCell(v: Cell): string {
  const s = v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

/** The point-level checklist, as the reference workbook lays it out. */
export function checklistRows(state: CloseState, period: Period, tasks: readonly CloseTask[]): Cell[][] {
  const rows: Cell[][] = [['SL No.', 'Account', 'Account name', 'Area', 'Team', 'Task', 'Checklist point', 'Status', 'Maker', 'Checker', 'Due', 'Review', 'Source', 'Key control', 'Amount', 'Evidence', 'NA reason']];
  let sl = 1;
  for (const t of tasks) {
    const acc = accountOf(state, t.account);
    const amt = accountAmount(state, period, acc);
    for (const p of t.points) {
      rows.push([sl++, t.account, acc?.name ?? '', t.area, teamName(state, t.team), t.title, p.text, p.status, nameOf(state, t.makerId), nameOf(state, t.checkerId), bdLabel(t.dueBd), t.review, t.source, t.keyControl ? 'Yes' : 'No', amt ?? null, p.evidence.map((e) => e.name).join('; '), p.naReason ?? '']);
    }
  }
  return rows;
}

export function checklistWorkbook(state: CloseState, period: Period, tasks: readonly CloseTask[]): Uint8Array<ArrayBuffer> {
  const summary: Cell[][] = [['Team', 'Tasks', 'Points', 'Done', 'Completed', 'In process', 'Not started', 'Not applicable']];
  for (const team of state.teams) {
    const ts = tasks.filter((t) => t.team === team.id);
    if (!ts.length) continue;
    const c = countPoints(ts.flatMap((t) => t.points));
    summary.push([team.name, ts.length, c.total, c.done, c.completed, c.inProcess, c.notStarted, c.na]);
  }
  return workbook([
    { name: 'Checklist', rows: checklistRows(state, period, tasks), widths: [7, 9, 28, 18, 16, 30, 60, 14, 18, 18, 8, 18, 10, 8, 14, 30, 30] },
    { name: 'Summary', rows: summary, widths: [18, 8, 8, 8, 10, 10, 10, 14] },
  ]);
}

function statementCells(title: string, heads: string[], rows: readonly StatementRow[]): Cell[][] {
  const out: Cell[][] = [[title, ...heads]];
  for (const r of rows) out.push([`${r.indent ? '   ' : ''}${r.label}`, ...(r.kind === 'heading' ? heads.map(() => null) : r.values.map((v) => (r.kind === 'eps' ? Math.round(v * 100) / 100 : Math.round(v))))]);
  return out;
}

/** Balance sheet and P&L in one workbook, in dollars. */
export function statementsWorkbook(state: CloseState, period: Period): Uint8Array<ArrayBuffer> | undefined {
  const b = periodBalances(state, period);
  if (!b) return undefined;
  const label = periodLabel(period);
  const status = period.status === 'Locked' ? 'Final' : 'Preliminary';
  const bs = balanceSheet(state.accounts, b.current, b.prior);
  const pl = profitAndLoss(state.accounts, b.month, b.priorMonth, b.current, state.isPublic);
  const sheets: Sheet[] = [
    { name: 'Balance sheet', rows: [[`${state.companyName} · Balance sheet · ${label} · ${status}`], ...statementCells('USD', [label, 'Prior month-end'], bs)], widths: [48, 16, 16], header: false },
    { name: 'Profit and loss', rows: [[`${state.companyName} · Statement of operations · ${label} · ${status}`], ...statementCells('USD', ['This month', 'Last month', 'Year to date'], pl)], widths: [48, 16, 16, 16], header: false },
  ];
  return workbook(sheets);
}

export function auditRows(state: CloseState, entries: readonly AuditEntry[]): Cell[][] {
  return [['Seq', 'Time', 'User', 'Object', 'Object id', 'Action', 'Old value', 'New value', 'Hash'], ...entries.map((e) => [e.seq, e.at, nameOf(state, e.userId), e.object, e.objectId, e.action, e.oldValue, e.newValue, e.hash])];
}

/**
 * The evidence pack: one zip with the checklist, sign-offs, every point's
 * evidence manifest (name, uploader, time, SHA-256), all chat, the audit
 * trail with its chain check, the statements and the KPIs.
 */
export function evidencePack(state: CloseState, period: Period): Uint8Array<ArrayBuffer> {
  const tasks = liveTasks(period);
  const evidence: Cell[][] = [['Account', 'Task', 'SL', 'Point', 'File', 'Size', 'Uploaded by', 'At', 'SHA-256']];
  const chat: Cell[][] = [['Account', 'Task', 'At', 'User', 'Message', 'Attachment']];
  const signoffs: Cell[][] = [['Account', 'Task', 'Maker', 'Checker', 'Review', 'Event', 'By', 'At', 'Comment']];
  for (const t of tasks) {
    for (const p of t.points) for (const e of p.evidence) evidence.push([t.account, t.title, p.slNo, p.text, e.name, e.size, nameOf(state, e.uploadedBy), e.at, e.sha256]);
    for (const m of t.messages) chat.push([t.account, t.title, m.at, nameOf(state, m.userId), m.body, m.attachment?.name ?? '']);
    for (const h of t.history) signoffs.push([t.account, t.title, nameOf(state, t.makerId), nameOf(state, t.checkerId), t.review, h.kind, nameOf(state, h.userId), h.at, h.comment ?? '']);
  }
  const k = kpis(state, period);
  const chain = verifyChain(state.audit);
  const readme = [
    `${state.companyName} · ${periodLabel(period)} close · evidence pack`,
    `Generated ${stamp(state.now)}. Status: ${period.status}.`,
    `Sign-offs: ${period.signoffs.map((s) => `${s.role} ${nameOf(state, s.userId)} ${s.at}`).join('; ') || 'none yet'}.`,
    `Audit trail: ${state.audit.length} entries, hash chain ${chain.ok ? 'verified' : `broken at entry ${chain.seq}`}.`,
    `KPIs: close day ${k.closeDay}, ${k.onTime}% on time, ${k.postCloseAdjustments} post-close adjustments, ${k.suggestionsAccepted} of ${k.suggestions} suggestions accepted.`,
    'Evidence files are listed in evidence.csv with their SHA-256 fingerprints; in this prototype the file contents stay on the uploader’s machine.',
  ].join('\n');
  const stmts = statementsWorkbook(state, period);
  const entries = [
    { path: 'README.txt', data: utf8(readme) },
    { path: 'checklist.csv', data: utf8(toCsv(checklistRows(state, period, tasks))) },
    { path: 'signoffs.csv', data: utf8(toCsv(signoffs)) },
    { path: 'evidence.csv', data: utf8(toCsv(evidence)) },
    { path: 'chat.csv', data: utf8(toCsv(chat)) },
    { path: 'audit-trail.csv', data: utf8(toCsv(auditRows(state, state.audit))) },
    { path: 'suggestions.csv', data: utf8(toCsv([['Account', 'Rule', 'Suggestion', 'Reason', 'Decision', 'By', 'Reason given'], ...period.suggestions.map((s) => [s.account, s.rule, s.title, s.reason, s.decision, nameOf(state, s.decidedBy), s.decisionReason ?? ''])])) },
    ...(stmts ? [{ path: 'financial-statements.xlsx', data: stmts }] : []),
  ];
  return zip(entries);
}
