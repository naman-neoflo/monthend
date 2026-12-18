import type { ApprovalRule, Connection, Finding, Schedule, Thresholds, UploadDuty } from '../model/types';

export const COMPANY_NAME = 'Northwind Software, Inc.';
export const SCOPE = 'US consolidated · 4 entities';

export const THRESHOLDS: Thresholds = {
  fluxAmount: 250_000,
  fluxPercent: 10,
  manualJe: 50_000,
  agedDays: 60,
  contractReview: 100_000,
  staleMonths: 4,
  escalateControllerDays: 1,
  escalateCfoDays: 2,
  recurringLowShare: 0.6,
  reserveRatioPts: 1.5,
};

export const UPLOADS: UploadDuty[] = [
  { id: 'UP-1', data: 'Bank statements (if feed fails)', responsibleId: 'dlee', dueBd: 1, backupId: 'kwright' },
  { id: 'UP-2', data: 'Intercompany schedule', responsibleId: 'akumar', dueBd: 1, backupId: 'mchen' },
  { id: 'UP-3', data: 'Payroll register', responsibleId: 'hbrooks', dueBd: 0, backupId: 'npetrova' },
  { id: 'UP-4', data: 'Fixed asset register', responsibleId: 'enovak', dueBd: 1, backupId: 'rgomez' },
  { id: 'UP-5', data: 'Legal update letter', responsibleId: 'mchen', dueBd: 3, backupId: 'dross' },
];

export const APPROVALS: ApprovalRule[] = [
  { id: 'AM-1', item: 'Release the checklist', approverId: 'mchen', backupId: 'rgomez' },
  { id: 'AM-2', item: 'Key control and key estimate second sign-off', approverId: 'mchen', backupId: 'dross' },
  { id: 'AM-3', item: 'Not applicable on a key control', approverId: 'mchen', backupId: 'dross' },
  { id: 'AM-4', item: 'Template and threshold changes', approverId: 'mchen', backupId: 'dross' },
  { id: 'AM-5', item: 'Final close approval', approverId: 'dross', backupId: 'mchen' },
  { id: 'AM-6', item: 'Write-offs above $25,000', approverId: 'dross', backupId: 'mchen' },
];

export const CONNECTIONS: Connection[] = [
  { id: 'CN-1', name: 'Accounting system (ERP)', detail: 'TB, subledgers and period lock · read-only connector', status: 'Connected', lastSync: '2026-12-01T09:02' },
  { id: 'CN-2', name: 'Bank feed', detail: '6 accounts · SFTP, daily at 7:30 AM', status: 'Connected', lastSync: '2026-12-03T07:30' },
  { id: 'CN-3', name: 'Payroll system', detail: 'Payroll register · monthly on BD0', status: 'Connected', lastSync: '2026-11-30T18:00' },
  { id: 'CN-4', name: 'Manual upload template', detail: 'TB and schedules as CSV or Excel', status: 'Template v3' },
  { id: 'CN-5', name: 'Single sign-on', detail: 'OIDC with MFA · external users MFA only', status: 'Connected' },
  { id: 'CN-6', name: 'Email', detail: 'Notifications and daily summary · SMTP', status: 'Connected' },
];

export const SCHEDULES: Schedule[] = [
  { job: 'tb-pull', label: 'Trial balance pull', when: 'BD+1 at 9:00 AM' },
  { job: 'tb-refresh', label: 'Trial balance refresh', when: 'BD+4 at 4:00 PM' },
  { job: 'validation', label: 'Validation checks', when: 'After every trial balance pull' },
  { job: 'checks', label: 'Suggested points', when: 'After validation passes' },
  { job: 'bank-feed', label: 'Bank feed', when: 'Daily at 7:30 AM' },
  { job: 'daily-summary', label: 'Daily summary email', when: 'Each business morning at 8:00 AM' },
  { job: 'reminders', label: 'Reminders and overdue alerts', when: 'Each business morning at 8:00 AM' },
  { job: 'escalation', label: 'Escalation check', when: 'Every business day from 9:00 AM, hourly' },
];

export const FINDINGS: Finding[] = [
  { id: 'F-1', text: 'Two Nov 30 customer receipts posted on Dec 1 (cash cutoff)', resolved: true },
  { id: 'F-2', text: 'Vendor bank detail change for Apex Supplies lacked a call-back record', resolved: true },
  { id: 'F-3', text: 'October professional fee accrual did not auto-reverse', resolved: true },
  { id: 'F-4', text: 'Duplicate payment of $3,400 to Brightline Media', resolved: true },
  { id: 'F-5', text: 'Prepaid software renewal amortized over 11 months instead of 12', resolved: true },
  { id: 'F-6', text: 'Payroll register missing two November leavers', resolved: true },
  { id: 'F-7', text: 'Intercompany US-01 and UK-02 differ by $8,200 (October management fee)', resolved: false },
  { id: 'F-8', text: 'Suspense account 1999 holds $12,450 (Nov 29 customer wire)', resolved: false },
  { id: 'F-9', text: 'UK-02 intercompany schedule has 3 unmapped accounts', resolved: false },
];

/** The UK-02 intercompany schedule Arjun uploaded on Dec 2: three of its accounts are not mapped yet. */
export const UK02_SCHEDULE = [
  'Period,2026-11-30',
  'company,counterparty,account,name,currency,amount',
  'UK-02,US-01,2410,Intercompany payable US-01,GBP,-1241800',
  'UK-02,US-01,2415,Intercompany management fee payable,GBP,-48000',
  'UK-02,US-01,2416,Intercompany interest payable,GBP,-6200',
  'UK-02,US-01,1415,Intercompany recharge receivable,GBP,12500',
].join('\n');

export const HEADCOUNT = { prior: 212, current: 214 };
